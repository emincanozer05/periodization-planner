// Sprint analysis from a video: list of saved analyses, a new one, the coach's check, the result.
// Records live in test.sprintVideo, the numbers come from SprintAnalysis. The video itself stays on
// this device (SprintDrafts), the record only knows its key.
const sprintVideoStore = (id) => 'analysis-' + id;
const sprintVideoBlank = (date) => ({ ...makeTest(), date, year: parseD(date).getFullYear(), battery: [] });

function SprintVideoList({ items, open, remove }) {
  return (
    <ul className="sv-list">
      {items.map((x) => (
        <li key={x.id}>
          <button className="sv-open" onClick={() => open(x)}>
            <b>{x.name}</b>
            <span>{spdDay(x.date)}</span>
          </button>
          <button className="sv-del" aria-label={x.name + ', ' + spdDay(x.date) + ' analizini sil'} onClick={() => remove(x)}>
            Sil
          </button>
        </li>
      ))}
    </ul>
  );
}

// `item` is a saved analysis, null starts a new one.
function SprintVideoFlow({ ath, item, names, owner, updAth, close }) {
  const saved = useRef(item?.record || null);
  const [meta, setMeta] = useState(() => {
    if (item) return { id: item.id, name: item.name, date: item.date, phase: item.record.phase || '' };
    let n = names.length + 1;
    while (names.includes('Sprint analizi ' + n)) n++;
    return { id: uid(), name: 'Sprint analizi ' + n, date: fmt(new Date()), phase: '' };
  });
  const [file, setFile] = useState(null);
  const [searching, setSearching] = useState(!!item);
  const [a, setA] = useState(() => (item ? SprintAnalysis.open(item.record) : null));
  const [step, setStep] = useState(item ? 'result' : 'setup');
  const [dirty, setDirty] = useState(false);
  const [note, setNote] = useState('');
  const [failure, setFailure] = useState('');
  const [fps, setFps] = useState('');
  const [busy, setBusy] = useState(null);
  const [notes, setNotes] = useState([]);
  // The model's output of this visit, kept for another runner in the picture or another capture rate.
  // `kept` is the one stored on this device with the analysis, it is written once.
  const [kept, setKept] = useState(null);
  const raw = useRef(null), job = useRef(null), view = useRef({});
  const [people, setPeople] = useState(1);
  const pick = useRef(0), touched = useRef(false);
  // The result has been on screen, so leaving the check goes back to it.
  const checked = useRef(!!item);
  const show = (next) => {
    view.current = {};
    if (next === 'result') checked.current = true;
    setStep(next);
  };
  const angleSet = useSprintAngles();
  const stage = useSprintStage(file, {
    check: item?.record.clip,
    draw: (c, bitmap, frame) => sprintDrawStage(c, bitmap, frame, { a, points: true, keys: angleSet[0], ...view.current }),
  });
  useEffect(() => {
    if (item)
      SprintDrafts.load(sprintVideoStore(item.id)).then(
        (d) => {
          setFile(d.clips['video.file'] || null);
          setKept(d.clips['video.raw'] || null);
          setSearching(false);
        },
        () => setSearching(false),
      );
    return () => job.current?.terminate();
  }, []);
  const edit = (next, real = true) => {
    setA(next);
    setDirty(true);
    setNote('');
    if (real) touched.current = true;
  };
  const describe = (patch) => {
    setMeta({ ...meta, ...patch });
    setDirty(true);
    setNote('');
  };
  const { clip } = stage,
    capture = fps.trim() ? SprintRules.num(fps) : clip?.rate;
  const use = (rate, person = 0) => {
    const r = SprintAnalysis.start(raw.current, clip, rate, person);
    pick.current = person;
    touched.current = false;
    setPeople(r.people);
    setNotes(r.notes);
    edit(r.analysis, false);
    return r.analysis;
  };
  // Where a screen opens: the first touchdown, or the first frame with the athlete in it.
  const first = (x) => SprintAnalysis.contacts(x.events).find((r) => r.on)?.on.i ?? Math.max(0, x.frames.findIndex(Boolean));
  // Runs the model over the video, `then` gets what it saw.
  const analyse = (rate, then) => {
    setFailure('');
    if (!(rate > 0) || rate < clip.fileFps * 0.99)
      return setFailure('Çekim hızı dosya hızından düşük. Gerçek çekim hızını kontrol et.');
    const fail = (message) => {
      job.current?.terminate();
      job.current = null;
      setBusy(null);
      setFailure(message);
    };
    try {
      const w = new Worker('sprint-frames.js?v=5');
      job.current = w;
      setBusy(0);
      w.onerror = () => fail('Analiz başlatılamadı. Tarayıcıyı güncelle ve tekrar dene.');
      w.onmessage = ({ data }) => {
        if (job.current !== w) return;
        if (data.error) return fail(data.error);
        if (data.processed) return setBusy(data.processed);
        if (!data.raw) return;
        try {
          then(data);
          fail('');
        } catch (e) {
          fail(e.message);
        }
      };
      w.postMessage({ file, analyze: true, fps: rate });
    } catch {
      fail('Analiz başlatılamadı. Tarayıcıyı güncelle ve tekrar dene.');
    }
  };
  const begin = (data) => {
    raw.current = data;
    const next = use(capture);
    show('review');
    stage.jump(first(next));
  };
  // The calculation of today as an analysis of its own, the saved one is not touched.
  const renew = (data) => {
    const r = SprintAnalysis.renew(data, a);
    saved.current = null;
    touched.current = true;
    setKept(null);
    raw.current = data;
    setPeople(1);
    setNotes(r.notes);
    setMeta({ ...meta, id: uid(), name: meta.name.slice(0, 68) + ' · sürüm ' + SprintDetection.version });
    edit(r.analysis);
    if (!file || !clip) return setNote(r.notes.join(' '));
    show('review');
    stage.jump(first(r.analysis));
  };
  // Another capture rate: the steps are looked for again, unless the coach already corrected something.
  const retime = (rate) => {
    if (!(rate > 0) || rate < a.clip.fileFps * 0.99) return 'Çekim hızı dosya hızından düşük.';
    if (raw.current && !touched.current) use(rate, pick.current);
    else edit({ ...a, fps: rate });
    return '';
  };
  const other = () => {
    if (touched.current && !confirm('Düzeltmeler silinsin ve görüntüdeki diğer kişi ölçülsün mü?')) return;
    const next = use(a.fps, pick.current + 1);
    stage.jump(first(next));
  };
  const save = async () => {
    setFailure('');
    let r;
    try {
      const pack = (most) => SprintAnalysis.record({ ...meta, name: meta.name.trim() || 'Sprint analizi' }, a, Date.now(), most);
      r = pack(SprintAnalysis.room(ath.tests, meta.date, meta.id, pack(1)));
      updAth(ath.id, (x) => ({ tests: SprintAnalysis.save(x.tests, sprintVideoBlank(meta.date), r) }));
    } catch (e) {
      return setFailure(e.message);
    }
    saved.current = r;
    setDirty(false);
    setNote('Analiz kaydedildi.');
    const head = { id: sprintVideoStore(meta.id), uid: owner.uid, scope: 'analysis', updated: Date.now() },
      fresh = raw.current && !kept ? { 'video.raw': sprintRaw(raw.current, clip || a.clip) } : {};
    if (!file && !fresh['video.raw']) return;
    try {
      await SprintDrafts.save(head, { views: file ? { video: {} } : {} }, { ...(file && { 'video.file': file }), ...fresh });
    } catch {
      setNote('Analiz kaydedildi. Video bu cihazda saklanamadı, yeniden açarken dosyayı seçmen gerekir.');
      // Without the video what the model saw is small enough for a nearly full device.
      if (!fresh['video.raw']) return;
      try {
        await SprintDrafts.save(head, { views: {} }, fresh);
      } catch {
        return;
      }
    }
    if (fresh['video.raw']) setKept(fresh['video.raw']);
  };
  const back = () => {
    stage.stop();
    if (step === 'review' && (saved.current || checked.current)) return show('result');
    if (!a || !dirty || confirm('Kaydedilmemiş analiz silinsin mi?')) close();
  };
  const info = (
    <div className="sp-grid sv-meta">
      <label>
        Analiz adı
        <input value={meta.name} maxLength="80" disabled={busy != null} onChange={(e) => describe({ name: e.target.value })} />
      </label>
      <label>
        Analiz tarihi
        <input type="date" value={meta.date} disabled={busy != null} onChange={(e) => e.target.value && describe({ date: e.target.value })} />
      </label>
      <label>
        Sprint fazı
        <select value={meta.phase} disabled={busy != null} onChange={(e) => describe({ phase: e.target.value })}>
          <option value="">Belirtilmedi</option>
          {Object.entries(sprintPhaseNames).map(([k, name]) => (
            <option key={k} value={k}>{name}</option>
          ))}
        </select>
      </label>
    </div>
  );
  const choose = (title, hint) => (
    <label className={'sa-upload' + (file ? ' sa-chosen' : '')}>
      <b>{file ? file.name || 'Video' : title}</b>
      <span>{file ? 'Değiştir' : hint}</span>
      <input
        type="file" aria-label="Sprint videosu" accept="video/mp4,video/quicktime,.mov,.mp4,.m4v" disabled={busy != null}
        onChange={(e) => {
          if (!e.target.files[0]) return;
          setFailure('');
          setFps('');
          setFile(e.target.files[0]);
        }}
      />
    </label>
  );
  const working = busy != null && (
    <div className="sa-analysis">
      <p role="status">
        MediaPipe analizi sürüyor · {busy} / {clip.count} kare
      </p>
      <progress value={busy} max={clip.count} />
      <button
        onClick={() => {
          job.current?.terminate();
          job.current = null;
          setBusy(null);
        }}
      >
        Analizi durdur
      </button>
    </div>
  );
  const title = step === 'setup' ? 'Yeni analiz' : step === 'review' ? 'Ölçüm kontrolü' : meta.name;
  return (
    <section className="sprint-panel sp-accel sv">
      <SprintBack title={title} back={back} disabled={busy != null}>
        {step === 'result' && (
          <>
            <button disabled={!file || !clip || busy != null} title={file ? undefined : 'Düzenlemek için videoyu seç'} onClick={() => { stage.stop(); show('review'); }}>
              Düzenle
            </button>
            <button className="sp-main" disabled={(!dirty && !!saved.current) || busy != null} onClick={save}>
              {!dirty && saved.current ? 'Kaydedildi' : 'Kaydet'}
            </button>
          </>
        )}
      </SprintBack>
      {step === 'result' && (
        <p className="sv-sub">
          {spdDay(meta.date)}
          {meta.phase && ' · ' + sprintPhaseNames[meta.phase]}
        </p>
      )}
      {note && <p role="status">{note}</p>}
      {failure && <p role="alert">{failure}</p>}
      {step === 'setup' && (
        <>
          {info}
          {choose('Video yükle', 'MP4 veya MOV · Video cihazda kalır')}
          {file && (
            <SprintStage stage={stage} fps={capture || 30} label="Yüklenen video" className="sv-preview" />
          )}
          {working}
          {clip && busy == null && (
            <div className="sa-submit">
              <label className="sv-rate">
                Çekim hızı (fps)
                <input inputMode="decimal" placeholder={String(clip.rate).replace('.', ',')} value={fps} onChange={(e) => setFps(e.target.value)} />
              </label>
              <small>
                {clip.known ? 'Kameranın yazdığı hız kullanılır.' : 'Boşsa dosyanın hızı kullanılır. Ağır çekim videosunda gerçek çekim hızını yaz.'}
                {capture < SprintAnalysis.fast && ' 120 fps altında temas ve uçuş süresi ölçülmez.'}
              </small>
              <button className="sp-main" disabled={!stage.ready} onClick={() => analyse(capture, begin)}>
                Analiz Et
              </button>
            </div>
          )}
          {!file && <small>Koşuyu yandan, sabit kamerayla çek. Tercihen 240 fps, en az 120 fps. Bütün vücut kadrajda kalsın.</small>}
        </>
      )}
      {step === 'review' && a && (
        <SprintVideoReview
          stage={stage} a={a} edit={edit} view={view} angleSet={angleSet} notes={notes} info={info} retime={retime}
          other={raw.current && people > 1 ? other : null}
          done={() => {
            stage.stop();
            stage.jump(first(a));
            show('result');
          }}
        />
      )}
      {step === 'result' && !searching && (working || (
        <SprintRenew
          version={a.algo}
          run={kept ? () => renew(kept) : file && clip ? () => analyse(a.fps, renew) : null}
          label={kept ? 'Yeniden hesapla' : 'Videoyu yeniden analiz et'}
          note={kept ? 'Yeni sonuç ayrı bir analiz olarak açılır, bu kayıt değişmez.'
            : 'Ham veri bu cihazda yok, video yeniden analiz edilmeli.' + (file ? '' : ' Önce analizin videosunu seç.')}
        />
      ))}
      {step === 'result' && (
        <SprintVideoResult
          stage={stage} a={a} view={view} angleSet={angleSet}
          video={file && (!stage.error || clip) ? null : searching ? <p role="status">Video aranıyor…</p> : (
            <>
              {stage.error && <p role="alert">{stage.error}</p>}
              {choose('Analizin videosunu seç', 'Video bu cihazda yok. Tablolar videosuz da kullanılabilir.')}
            </>
          )}
        />
      )}
    </section>
  );
}

const sprintMomentNames = ['Basış', 'Temas ortası', 'Kalkış'];
// Steps of the run: every touchdown and toe-off can be moved, added and deleted, a step as a whole as well.
// A selected moment is found again by one event of its step, `on` says which of the two it is.
function SprintStepEditor({ a, rows, unsure, stage, go, change, undo }) {
  const [slot, setSlot] = useState(null), [problem, setProblem] = useState('');
  const { shown, ready } = stage;
  const row = slot && rows.find((r) => r.on === slot.key || r.off === slot.key),
    event = row ? (slot.on ? row.on : row.off) : null;
  const m = useMemo(() => SprintAnalysis.measure({ ...a, tape: null }), [a]);
  const hz = new Map(rows.filter((r) => r.on).map((r, n) => [r, m.steps[n].hz]));
  // Counted like the results, from touchdown to touchdown. A toe-off alone is not a step.
  const count = new Map([...hz.keys()].map((r, n) => [r, n + 1]));
  const attempt = (fn) => {
    setProblem('');
    try {
      fn();
    } catch (e) {
      setProblem(e.message);
    }
  };
  const put = (e, old, mate) => {
    const events = SprintAnalysis.place(a.events, e, old, mate);
    change({ ...a, events });
    return events.find((x) => x.i === e.i && x.foot === e.foot);
  };
  const drop = (list) => {
    setProblem('');
    setSlot(null);
    change({ ...a, events: a.events.filter((x) => !list.includes(x)) });
  };
  const open = (r, on) => {
    const e = on ? r.on : r.off;
    setProblem('');
    setSlot({ key: r.on || r.off, on });
    if (e) go(e.i);
  };
  const cell = (r, on) => {
    const e = on ? r.on : r.off, low = e && unsure.includes(e.i);
    return (
      <button
        aria-pressed={r === row && slot.on === on}
        className={low ? 'sa-low' : ''}
        title={low ? 'Düşük güvenilirlik, kareyi kontrol et' : undefined}
        aria-label={sprintFoot(r.foot) + (on ? ' basış' : ' kalkış') + (e ? ' · kare ' + (e.i + 1) : ' · işaretlenmedi')}
        onClick={() => open(r, on)}
      >
        {e ? e.i + 1 : '—'}
      </button>
    );
  };
  const kind = slot?.on ? 'basış' : 'kalkış';
  return (
    <>
      <div className="sv-head">
        <h4>Adım ve zemin temasları</h4>
        <small role="status" aria-label="Adım özeti">{m.all.count} adım · {m.all.hz ? sprintNum(m.all.hz, 2) + ' adım/s' : 'frekans ölçülemedi'}</small>
      </div>
      {rows.length === 0 && <small>Henüz işaret yok. Videoda basış karesine gel ve aşağıdan ekle.</small>}
      {rows.length > 0 && (
        <div className="sv-steps">
          <small>Adım</small><small>Basış</small><small>Kalkış</small><small>adım/s</small><small />
          {rows.map((r, n) => (
            <React.Fragment key={(r.on || r.off).i + '-' + r.foot}>
              <span>
                {count.get(r) || '—'} · {sprintFoot(r.foot)}
                {rows[n + 1]?.foot === r.foot && <i title="Arada karşı ayağın basışı işaretlenmemiş">eksik adım</i>}
              </span>
              {cell(r, true)}
              {cell(r, false)}
              <span className="sv-hz">{sprintNum(hz.get(r), 2)}</span>
              <button className="sv-del" aria-label={r.on ? count.get(r) + '. adımı sil' : sprintFoot(r.foot) + ' kalkışı sil'} onClick={() => drop([r.on, r.off])}>Sil</button>
              {r === row && (
                <div className="sa-change">
                  <b>{sprintFoot(r.foot)} {kind}</b>
                  <span>{!event ? 'işaretlenmedi' : 'Kare ' + (event.i + 1) + (ready && shown !== event.i ? ' → ' + (shown + 1) : '')}</span>
                  <button
                    className="sa-accept" disabled={!ready || event?.i === shown}
                    onClick={() => attempt(() => setSlot({ key: put({ i: shown, foot: r.foot, on: slot.on }, event, slot.on ? r.off : r.on), on: slot.on }))}
                  >
                    {event ? 'Ekrandaki kareye taşı' : 'Ekrandaki kareyi işaretle'}
                  </button>
                  {event && (slot.on ? r.off : r.on) && <button onClick={() => drop([event])}>Yalnız {kind}ı sil</button>}
                  <button
                    onClick={() => attempt(() => {
                      const events = SprintAnalysis.turn(a.events, r), key = r.on || r.off;
                      change({ ...a, events });
                      setSlot({ key: events[a.events.indexOf(key)], on: slot.on });
                    })}
                  >
                    {sprintFoot(1 - r.foot)} ayağa çevir
                  </button>
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      )}
      {problem && <p role="alert">{problem}</p>}
      <small className="sv-here">Ekrandaki kareye ekle{shown == null ? '' : ' · kare ' + (shown + 1)}</small>
      <div className="sv-add" role="group" aria-label="Ekrandaki kareye ekle">
        {[[0, true], [1, true], [0, false], [1, false]].map(([foot, on]) => (
          <button
            key={foot + '' + on} disabled={!ready}
            // After a touchdown the toe-off of the same step is what comes next.
            onClick={() => attempt(() => setSlot({ key: put({ i: shown, foot, on }), on: false }))}
          >
            + {sprintFoot(foot)} {on ? 'basış' : 'kalkış'}
          </button>
        ))}
        <button disabled={!undo} onClick={undo}>Son değişikliği geri al</button>
        <button
          disabled={!rows.length}
          onClick={() => confirm('Bütün basış ve kalkışlar silinsin mi? Sonra istediğin kareleri kendin eklersin.') && drop(a.events)}
        >
          Bütün adımları sil
        </button>
      </div>
    </>
  );
}

function SprintVideoReview({ stage, a, edit, view, angleSet, notes, info, retime, other, done }) {
  const [points, setPoints] = useState(true), [showAngles, setShowAngles] = useState(true), [side, setSide] = useState('both');
  // '' watch, 'fix' move joints, 'tape' mark the calibration.
  const [mode, setMode] = useState('');
  const [held, setHeld] = useState(null), [placing, setPlacing] = useState(null);
  const [problem, setProblem] = useState('');
  const [tape, setTape] = useState(() => a.tape || { points: [], at: [3, 6] });
  const [metres, setMetres] = useState(() => (a.tape?.at || [3, 6]).map((m) => String(m).replace('.', ',')));
  const [rate, setRate] = useState('');
  const past = useRef([]), lens = useRef(null), hold = useRef(null);
  const { shown, ready } = stage;
  const body = useMemo(() => (shown == null ? { p: [] } : SprintAnalysis.body(a, shown)), [a, shown]);
  const angles = useMemo(() => SprintAnalysis.angles(body, a.dir), [body, a.dir]);
  const doubts = useMemo(() => SprintAnalysis.doubts(body), [body]);
  const rows = useMemo(() => SprintAnalysis.contacts(a.events), [a.events]);
  // Marked moments the coach should look at: an unsure event, or a joint of its angles that is unsure or missing.
  const unsure = useMemo(() => {
    const list = new Set();
    a.events.forEach((e) => {
      const d = SprintAnalysis.doubts(SprintAnalysis.body(a, e.i));
      if ((e.score != null && e.score < SprintDetection.low) || d.low.length + d.missing.length) list.add(e.i);
    });
    return [...list].sort((x, y) => x - y);
  }, [a]);
  view.current = {
    points, keys: showAngles && mode !== 'tape' ? angleSet[0] : [], sides: side === 'both' ? [0, 1] : [Number(side)],
    view: mode === 'fix' ? lens.current : null, held, tape: mode === 'tape' || tape.points.length === 6 ? tape : null,
  };
  // Toggles live in this screen only, so it repaints itself.
  useLayoutEffect(stage.paint);
  const change = (next) => {
    past.current = [...past.current.slice(-49), a];
    setProblem('');
    edit(next);
  };
  const leave = () => {
    lens.current = null;
    setMode('');
    setHeld(null);
    setPlacing(null);
  };
  const go = (i) => {
    leave();
    stage.jump(i);
  };
  const openJoints = () => {
    stage.stop();
    const { w, h } = stage.size(),
      box = SprintGeometry.around(body, w, h);
    lens.current = { ...box, z: 1000 / Math.max(box.w, box.h) };
    setHeld(null);
    setPlacing(null);
    setMode('fix');
  };
  const spot = (e) => {
    const [x, y, k] = sprintSpot(e, stage.canvas.current),
      v = mode === 'fix' ? lens.current : null;
    return v ? [v.x + x / v.z, v.y + y / v.z, k * v.z] : [x, y, k];
  };
  const put = (k, x, y, base) => {
    const inside = (v, full) => Math.round(4 * Math.min(full - 1, Math.max(0, v))) / 4;
    edit({
      ...base,
      fixes: [
        ...base.fixes.filter((f) => f.i !== shown || f.k !== SprintGeometry.source(k, shown, base.flips)),
        { i: shown, k: SprintGeometry.source(k, shown, base.flips), x: x < 0 ? -1 : inside(x, a.w), y: x < 0 ? -1 : inside(y, a.h) },
      ],
    });
  };
  const down = (e) => {
    if (!ready || !e.isPrimary || !mode) return;
    const [x, y, k] = spot(e);
    if (mode === 'tape') {
      if (tape.points.length >= 6) return;
      const next = { ...tape, points: [...tape.points, Math.round(10 * x) / 10, Math.round(10 * y) / 10] };
      try {
        if (next.points.length === 6) {
          const c = SprintGeometry.calibration(next.points, next.at);
          if (a.dir && c.dir !== a.dir) throw Error('Bant sırası koşu yönüyle uyuşmuyor. 0 m bandından başla.');
          change({ ...a, tape: next });
        }
        setProblem('');
        setTape(next);
      } catch (error) {
        setProblem(error.message);
      }
      return;
    }
    let joint = placing, at = [x, y];
    past.current = [...past.current.slice(-49), a];
    if (placing != null) {
      put(placing, x, y, a);
      setPlacing(null);
    } else {
      const near = SprintAnalysis.joints
        .filter((n) => SprintGeometry.valid(body.p[n]))
        .map((n) => [n, k * Math.hypot(body.p[n][0] - x, body.p[n][1] - y)])
        .sort((p, q) => p[1] - q[1])[0];
      if (!near || near[1] > 32) {
        past.current.pop();
        return setHeld(null);
      }
      joint = near[0];
      at = body.p[joint];
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    hold.current = { joint, x, y, dx: at[0] - x, dy: at[1] - y, base: a, live: placing != null };
    setHeld(joint);
  };
  // The joint moves by as much as the finger does, so the finger does not have to cover it.
  const drag = (e) => {
    const h = hold.current;
    if (!h) return;
    const [x, y, k] = spot(e);
    if (!h.live && k * Math.hypot(x - h.x, y - h.y) < 3) return;
    h.live = true;
    put(h.joint, x + h.dx, y + h.dy, h.base);
  };
  const drop = (e) => {
    const h = hold.current;
    hold.current = null;
    if (!h) return;
    if (e.type === 'pointercancel') edit(h.base);
    // A tap that only selects is not a correction.
    if (!h.live || e.type === 'pointercancel') past.current.pop();
  };
  // Tapes are marked from 0 m in the running direction, so another direction needs them again.
  const turn = (dir) => {
    if (a.dir === dir) return;
    change({ ...a, dir, tape: null });
    setTape({ ...tape, points: [] });
  };
  const own = a.fixes.filter((f) => f.i === shown);
  const undo = () => {
    const last = past.current.pop();
    setHeld(null);
    setProblem('');
    setTape(last.tape || { points: [], at: tape.at });
    edit(last);
  };
  const names = (list) => list.map(sprintVideoJoint).join(', ');
  const next = unsure.find((i) => i > (shown ?? -1)) ?? unsure[0];
  const suggestion = useMemo(() => SprintAnalysis.rate(a), [a]);
  const clock = (value) => {
    setProblem(retime(value));
    setRate('');
  };
  return (
    <>
      {notes.map((n) => (
        <p key={n} className="sa-warning">{n}</p>
      ))}
      {suggestion && (
        <div className="sa-odd">
          <span>Adım frekansı {a.fps} fps ile olağan dışı. Video ağır çekim olabilir, gerçek çekim hızı {suggestion} fps mi?</span>
          <button onClick={() => clock(suggestion)}>{suggestion} fps kullan</button>
        </div>
      )}
      <div className={'sa-review sv-review' + (mode === 'fix' ? ' sa-fixing' : '')}>
        <div>
          <div className="sv-tools" role="group" aria-label="Görünüm">
            <button aria-pressed={points} onClick={() => setPoints(!points)}>Anatomik noktalar</button>
            <button aria-pressed={showAngles} onClick={() => setShowAngles(!showAngles)}>Açılar</button>
            <select aria-label="Gösterilen taraf" value={side} onChange={(e) => setSide(e.target.value)}>
              <option value="both">Sağ ve sol</option>
              <option value="0">Yalnız sol</option>
              <option value="1">Yalnız sağ</option>
            </select>
          </div>
          {showAngles && <SprintAnglePick keys={angleSet[0]} set={angleSet[1]} />}
          <SprintStage
            stage={mode === 'fix' ? { ...stage, jump: go, play: () => { leave(); stage.play(); } } : stage}
            fps={a.fps} label="Analiz videosu"
            className={mode === 'tape' ? 'sv-pick' : ''}
            pointer={{ onPointerDown: down, onPointerMove: drag, onPointerUp: drop, onPointerCancel: drop }}
          />
          <div className="sv-tools">
            {mode === 'fix' ? (
              <>
                <button className="sp-main" onClick={leave}>Nokta düzeltmeyi bitir</button>
                {held != null && SprintGeometry.valid(body.p[held]) && (
                  <button onClick={() => { past.current.push(a); put(held, -1, -1, a); setHeld(null); }}>
                    {sprintVideoJoint(held)} görünmüyor, kaldır
                  </button>
                )}
                {own.length > 0 && (
                  <button onClick={() => { change({ ...a, fixes: a.fixes.filter((f) => f.i !== shown) }); setHeld(null); }}>Bu kareyi ilk hâline döndür</button>
                )}
              </>
            ) : (
              <>
                <button disabled={!ready} onClick={openJoints}>Nokta düzelt</button>
                <button disabled={!ready} title="Bu kareden itibaren sağ ve sol bacağı değiştirir" onClick={() => change(SprintAnalysis.flip(a, shown))}>
                  {a.flips.includes(shown) ? 'Bacak değişimini geri al' : 'Sağ-sol bacağı değiştir'}
                </button>
              </>
            )}
            <button disabled={!past.current.length} onClick={undo}>Geri al</button>
          </div>
          {mode === 'fix' && (
            <>
              <small>
                {placing != null ? sprintVideoJoint(placing) + ' için doğru yere dokun.' : held != null ? sprintVideoJoint(held) + ' seçili. Sürükleyerek taşı.' : 'Yanlış duran noktayı sürükle.'}
              </small>
              {doubts.missing.length > 0 && (
                <div className="sv-chips" role="group" aria-label="Tespit edilemeyen noktalar">
                  {doubts.missing.map((k) => (
                    <button key={k} aria-pressed={placing === k} onClick={() => { setHeld(null); setPlacing(placing === k ? null : k); }}>
                      {sprintVideoJoint(k)} ekle
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {problem && <p role="alert">{problem}</p>}
        </div>
        <div className="sv-side">
          <h4>Bu karedeki açılar</h4>
          {!angleSet[0].length ? <small>Videonun üstünden görmek istediğin açıları seç.</small> : <table className="sv-now" aria-label="Bu karedeki açılar">
            <thead>
              <tr><th>Açı</th><th>Sol</th><th>Sağ</th></tr>
            </thead>
            <tbody>
              {angleSet[0].map((k) => (
                <tr key={k}>
                  <th scope="row">{sprintAngleNames[k]}</th>
                  {angles[k].map((r, i) => (
                    <td key={i} colSpan={angles[k].length === 1 ? 2 : 1} className={r?.low ? 'sv-low' : ''}>
                      {sprintDegrees(r?.v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>}
          {doubts.low.length > 0 && <small className="sa-warning">Düşük güvenilirlik: {names(doubts.low)}</small>}
          {doubts.missing.length > 0 && (
            <small>{doubts.missing.length === SprintAnalysis.joints.length ? 'Bu karede ölçülebilen nokta yok.' : 'Tespit edilemedi: ' + names(doubts.missing)}</small>
          )}
          <SprintStepEditor a={a} rows={rows} unsure={unsure} stage={stage} go={go} change={change} undo={past.current.length ? undo : null} />
        </div>
      </div>
      <details className="sa-tools">
        <summary>Mesafe kalibrasyonu{a.tape && a.still ? ' · yapıldı' : ''}</summary>
        {!a.still ? (
          <p>Kamera sabit bulunmadığı için mesafe ölçülemez.</p>
        ) : (
          <div className="sa-tape">
            <small>Koşu çizgisinde mesafesi bilinen üç işaret gerekir. Adım uzunluğu yalnız bu işaretlerin arasında ölçülür.</small>
            {['Orta işaret (m)', 'Son işaret (m)'].map((name, n) => (
              <label key={name}>
                {name}
                <input
                  inputMode="decimal" value={metres[n]}
                  onChange={(e) => {
                    const text = metres.map((m, i) => (i === n ? e.target.value : m)),
                      at = text.map(SprintRules.num);
                    setMetres(text);
                    setProblem('');
                    if (!(at[0] > 0 && at[1] > at[0])) return;
                    setTape({ ...tape, at });
                    if (tape.points.length === 6)
                      try {
                        SprintGeometry.calibration(tape.points, at);
                        change({ ...a, tape: { ...tape, at } });
                      } catch (error) {
                        change({ ...a, tape: null });
                        setProblem(error.message);
                      }
                  }}
                />
              </label>
            ))}
            {mode === 'tape' ? (
              <>
                <span>
                  {tape.points.length === 6 ? 'Üç işaret tamam.' : ['0 m', ...tape.at.map((m) => String(m).replace('.', ',') + ' m')][tape.points.length / 2] + ' işaretine dokun'}
                </span>
                <button onClick={() => { if (tape.points.length < 6) setTape({ ...tape, points: [] }); leave(); }}>{tape.points.length === 6 ? 'Bitir' : 'Vazgeç'}</button>
              </>
            ) : (
              <button onClick={() => { stage.stop(); leave(); if (a.tape) change({ ...a, tape: null }); setTape({ ...tape, points: [] }); setMode('tape'); }}>
                {a.tape ? 'Yeniden işaretle' : 'İşaretleri göster'}
              </button>
            )}
            {a.tape && <button onClick={() => { leave(); change({ ...a, tape: null }); setTape({ ...tape, points: [] }); }}>Kalibrasyonu kaldır</button>}
          </div>
        )}
      </details>
      <details className="sa-tools">
        <summary>Analiz bilgileri</summary>
        {info}
        <small>Hesap sürümü {a.algo}</small>
        <div className="sa-tape">
          <span>Koşu yönü</span>
          {[[1, 'Soldan sağa'], [-1, 'Sağdan sola']].map(([d, name]) => (
            <button key={d} aria-pressed={a.dir === d} onClick={() => turn(d)}>{name}</button>
          ))}
        </div>
        <div className="sa-tape">
          <label>
            Çekim hızı (fps)
            <input inputMode="decimal" placeholder={String(a.fps).replace('.', ',')} value={rate} onChange={(e) => setRate(e.target.value)} />
          </label>
          <button disabled={!(SprintRules.num(rate) > 0)} onClick={() => clock(SprintRules.num(rate))}>Uygula</button>
          {other && <button onClick={other}>Görüntüdeki diğer kişiyi ölç</button>}
        </div>
      </details>
      <div className="sa-submit">
        <small>
          {unsure.length > 0 ? unsure.length + ' işaretli karede düşük güvenilirlikli veya eksik nokta var.' : 'İşaretli karelerde düşük güvenilirlikli nokta yok.'}
        </small>
        {unsure.length > 0 && <button onClick={() => go(next)}>Sıradakine bak</button>}
        <button className="sp-main" onClick={() => { leave(); done(); }}>Sonuçları Getir</button>
      </div>
    </>
  );
}

function SprintVideoResult({ stage, a, view, angleSet, video }) {
  const [step, setStep] = useState(0);
  const [m, problem] = useMemo(() => {
    try {
      return [SprintAnalysis.measure(a), ''];
    } catch (e) {
      return [SprintAnalysis.measure({ ...a, tape: null }), e.message];
    }
  }, [a]);
  view.current = {};
  useLayoutEffect(stage.paint);
  const seek = (i) => {
    if (i == null || !stage.clip) return;
    stage.stop();
    stage.jump(i);
    stage.canvas.current?.scrollIntoView({ block: 'nearest' });
  };
  const at = stage.clip ? stage.target : null;
  return (
    <>
      {video || <SprintStage stage={stage} fps={a.fps} label="Analiz videosu" className="sv-result" />}
      {problem && <p role="alert">{problem}</p>}
      <SprintAngleTable m={m} angleSet={angleSet} step={Math.min(step, Math.max(0, m.steps.length - 1))} pick={setStep} seek={seek} at={at} />
      <SprintStepTable m={m} a={a} seek={seek} at={at} />
    </>
  );
}

function SprintAngleTable({ m, angleSet, step, pick, seek, at }) {
  const s = m.steps[step];
  return (
    <div className="sv-table">
      <h4>Vücut açıları</h4>
      {!s ? (
        <p>İşaretli basış yok. Düzenle ekranında basış ve kalkış ekle.</p>
      ) : (
        <>
          <div className="sv-chips" role="group" aria-label="Adım seç">
            {m.steps.map((x) => (
              <button key={x.n} aria-pressed={x.n === step} onClick={() => { pick(x.n); seek(x.frames[0]); }}>
                {x.n + 1} · {sprintFoot(x.foot)}
              </button>
            ))}
          </div>
          <SprintAnglePick keys={angleSet[0]} set={angleSet[1]} />
          <div className="sp-scroll">
            <table aria-label="Vücut açıları">
              <thead>
                <tr>
                  <th rowSpan="2">Açı</th>
                  {sprintMomentNames.map((name, n) => (
                    <th key={name} colSpan="2" scope="colgroup">
                      {name}
                      <small>{s.frames[n] == null ? 'işaretlenmedi' : 'Kare ' + (s.frames[n] + 1)}</small>
                    </th>
                  ))}
                </tr>
                <tr>
                  {[0, 1, 2].flatMap((n) => [0, 1].map((k) => (
                    <th key={n + '' + k} scope="col">{sprintFoot(k)}</th>
                  )))}
                </tr>
              </thead>
              <tbody>
                {angleSet[0].map((key) => (
                  <tr key={key}>
                    <th scope="row">{sprintAngleNames[key]}</th>
                    {s.angles.flatMap((set, n) => (set ? set[key] : key === 'trunk' ? [null] : [null, null]).map((r, k, all) => (
                      <td key={n + '' + k} colSpan={all.length === 1 ? 2 : 1}>
                        {r ? (
                          <button
                            className={r.low ? 'sv-low' : ''}
                            aria-pressed={at === s.frames[n]}
                            title={r.low ? 'Düşük güvenilirlik' : undefined}
                            aria-label={(all.length === 1 ? '' : sprintFoot(k) + ' ') + sprintAngleNames[key] + ', ' + sprintMomentNames[n] + ', kare ' + (s.frames[n] + 1) + ': ' + sprintDegrees(r.v)}
                            onClick={() => seek(s.frames[n])}
                          >
                            {sprintDegrees(r.v)}
                          </button>
                        ) : '—'}
                      </td>
                    )))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small>
            Ayak bileği, diz, kalça, omuz ve dirsek eklem iç açısıdır. Gövde ve tibia dikeyden ölçülür, koşu yönüne eğim pozitiftir.
            Sarı değerlerde en az bir nokta düşük güvenilirliklidir, görünmeyen noktalar boş kalır.
          </small>
        </>
      )}
    </div>
  );
}

const sprintStepFields = [
  ['contact', 'Zemin temas süresi', 'ms', 0],
  ['flight', 'Uçuş süresi', 'ms', 0],
  ['time', 'Adım süresi', 'ms', 0],
  ['hz', 'Adım frekansı', 'adım/s', 2],
  ['length', 'Adım uzunluğu', 'm', 2],
];
function SprintStepTable({ m, a, seek, at }) {
  const row = (name, data) => (
    <tr key={name}>
      <th scope="row">{name}</th>
      {sprintStepFields.map(([k, , , digits]) => <td key={k}>{sprintNum(data[k], digits)}</td>)}
    </tr>
  );
  const why = [
    a.fps < SprintDetection.least ? 'Kare hızı 50 fps altında olduğu için süre ve frekans ölçülmedi.'
      : a.fps < SprintAnalysis.fast && 'Kare hızı 120 fps altında olduğu için temas ve uçuş süresi ölçülmedi.',
    !m.even && 'Videonun hızı koşu sırasında değiştiği için süre ve frekans ölçülmedi.',
    !m.calibrated && 'Geçerli kalibrasyon olmadığı için adım uzunluğu ölçülmedi.',
    m.steps.some((s) => s.broken) && 'Arada işaretlenmemiş basış olan adımların süresi boş bırakıldı.',
  ].filter(Boolean);
  return (
    <div className="sv-table">
      <h4>Spatiotemporal sprint parametreleri</h4>
      <div className="sp-scroll">
        <table className="sv-par" aria-label="Spatiotemporal sprint parametreleri">
          <thead>
            <tr>
              <th>Adım</th>
              {sprintStepFields.map(([k, name, unit]) => (
                <th key={k} scope="col">
                  {name} <small>{unit}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {m.steps.map((s) => (
              <tr key={s.n}>
                <th scope="row">
                  <button aria-pressed={at === s.frames[0]} aria-label={s.n + 1 + '. adım, ' + sprintFoot(s.foot) + ', basış karesi ' + (s.frames[0] + 1)} onClick={() => seek(s.frames[0])}>
                    {s.n + 1} · {sprintFoot(s.foot)}
                  </button>
                </th>
                {sprintStepFields.map(([k, , , digits]) => {
                  const frame = k === 'flight' ? s.frames[2] : k === 'contact' ? s.frames[0] : s.next;
                  return (
                    <td key={k}>
                      {s[k] == null ? '—' : <button aria-pressed={at === frame} onClick={() => seek(frame)}>{sprintNum(s[k], digits)}</button>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            {row('Ortalama', m.all)}
            {row('Sol', m.sides[0])}
            {row('Sağ', m.sides[1])}
            <tr>
              <th scope="row">Sağ-sol asimetri</th>
              {sprintStepFields.map(([k]) => (
                <td key={k}>
                  {m.asym[k] ? '%' + sprintNum(m.asym[k].v, 1) : '—'}
                  {m.asym[k]?.foot != null && <small>{sprintFoot(m.asym[k].foot).toLowerCase()} yüksek</small>}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">Adım sayısı</th>
              <td colSpan="5">
                {m.all.count} <small>{m.sides[0].count} sol, {m.sides[1].count} sağ</small>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <small>
        Adım süresi bir basıştan karşı ayağın basışına kadardır. Süreler videonun kare zamanlarından hesaplanır, {String(a.fps).replace('.', ',')} fps ile bir kare {sprintNum(m.frame, 1)} ms sürer.
        Asimetri, iki taraf farkının ortalamaya oranıdır.
      </small>
      {why.map((t) => <small key={t}>{t}</small>)}
    </div>
  );
}
