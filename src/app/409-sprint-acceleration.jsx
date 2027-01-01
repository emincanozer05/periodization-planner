// The legacy panel owns the archive and optional text generation. Mount it
// only when the coach explicitly opens the other sprint tools.
function SprintWorkspace(props) {
  const { ath, updAth } = props;
  const [legacy, setLegacy] = useState(false);
  const [validation, setValidation] = useState(false);
  const stats = useMemo(() => {
    const roster = [ath, ...(props.athletes || []).filter((a) => a.id !== ath.id)];
    return SprintDetection.validation(
      roster.flatMap((a) =>
        (a.tests || []).flatMap((t) =>
          Object.entries(t.sprintAccel?.trials || {}).map(([n, trial]) => ({
            ...trial,
            label: (a.name || 'Sporcu') + ' · ' + t.date + ' · ' + n + '. deneme',
          })),
        ),
      ),
    );
  }, [ath, props.athletes]);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState('');
  const [settings, setSettings] = useState(false);
  const [selected, setSelected] = useState('');
  const [session, setSession] = useState(null);
  const denied = ath.videoConsent === 'no';
  const days = (ath.tests || [])
    .filter((t) => t.sprintAccel?.v === 1)
    .sort((a, b) => b.date.localeCompare(a.date));
  const active = days.find((t) => t.date === selected) || days[0];
  if (settings) return <SprintThresholds ath={ath} updAth={updAth} back={() => setSettings(false)} />;
  if (validation) return <SprintValidation stats={stats} back={() => setValidation(false)} />;
  if (legacy)
    return (
      <>
        <button className="btn" onClick={() => setLegacy(false)}>
          ← 0–10 m ivmelenme
        </button>
        <SprintPanel {...props} />
      </>
    );
  return (
    <section className="sprint-panel sp-accel">
      <div className="sa-title">
        <div>
          <h3>Sprint analizi</h3>
          <small>0–10 m · {ath.name}</small>
        </div>
        {!editing && !denied && (
          <button
            className="sp-main"
            onClick={() => {
              setSession(null);
              setEditing(true);
              setSaved('');
            }}
          >
            Yeni deneme
          </button>
        )}
      </div>
      {denied ? (
        <p role="alert">Bu sporcu için video analizi izni verilmemiş.</p>
      ) : (
        ath.videoConsent !== 'yes' && <p>Çekimden önce video analiz iznini al ve sporcu profiline işle.</p>
      )}
      {editing && !denied ? (
        <SprintTrial
          ath={ath}
          days={days}
          updAth={updAth}
          validated={stats.passed}
          athletes={props.athletes}
          close={(note, view) => {
            if (view) {
              setSession(view);
              setSelected(view.date);
            }
            setEditing(false);
            setSaved(note);
          }}
        />
      ) : (
        <>
          {saved && <p role="status">{saved}</p>}
          {!days.length && !denied && (
            <small>İlk dört adımı incelemek için yandan çekilmiş bir video kullan.</small>
          )}
          {active && (
            <>
              {days.length > 1 && (
                <label className="sa-history">
                  Test tarihi
                  <select
                    value={active.date}
                    onChange={(e) => {
                      setSaved('');
                      setSelected(e.target.value);
                    }}
                  >
                    {days.map((t) => (
                      <option key={t.date} value={t.date}>
                        {t.date}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <SprintAthleteCard
                key={active.date}
                ath={ath}
                athletes={props.athletes}
                day={active}
                session={session?.date === active.date ? session : null}
              />
            </>
          )}
          {active && (
            <details key={active.id} className="sa-day">
              <summary>Denemeleri incele</summary>
              {Object.entries(active.sprintAccel.trials).map(([number, r]) => (
                <details key={number}>
                  <summary>
                    Deneme {number} · 0–10 m <b>{sprintNum(r.t10, 2)} s</b> · {r.fps} fps
                  </summary>
                  <p>
                    0–5 m {r.t5 == null ? '—' : sprintNum(r.t5, 2) + ' s'} · Bacak {sprintNum(r.legCm)} cm ·
                    İlk basış {sprintFoot(r.foot)}
                  </p>
                  <SprintIntervals run={r} />
                  <SprintAngles run={r} />
                  <SprintPredictions run={r} />
                  <small>
                    Basış / kalkış kareleri ·{' '}
                    {[0, 2, 4, 6].map((n) => r.marks[n] + 1 + ' / ' + (r.marks[n + 1] + 1)).join(' · ')}
                    {r.marks[8] != null && ' · 5. basış ' + (r.marks[8] + 1)}
                  </small>
                </details>
              ))}
            </details>
          )}
          <details className="sa-more">
            <summary>Diğer araçlar</summary>
            <div className="sp-line">
              <button onClick={() => setSettings(true)}>Eşikler</button>
              <button onClick={() => setValidation(true)}>Doğrulama</button>
              <button onClick={() => setLegacy(true)}>Diğer sprint analizleri ve arşiv</button>
            </div>
          </details>
        </>
      )}
    </section>
  );
}

function SprintIntervals({ run }) {
  if (run.fps < 120) return <p>120 fps altında videodan süre ve frekans gösterilmez.</p>;
  const row = (label, data) => (
    <tr key={label}>
      <th scope="row">{label}</th>
      <td>{sprintNum(data.contact)}</td>
      <td>{sprintNum(data.flight)}</td>
      <td>{sprintNum(data.hz, 2)}</td>
    </tr>
  );
  return (
    <>
      <div className="sp-scroll">
        <table aria-label="İlk dört adım">
          <thead>
            <tr>
              <th>Adım</th>
              <th>Temas (ms)</th>
              <th>Uçuş (ms)</th>
              <th>Frekans (Hz)</th>
            </tr>
          </thead>
          <tbody>{run.steps.map((s, i) => row(i + 1 + ' · ' + sprintFoot((run.foot + i) % 2), s))}</tbody>
          <tfoot>{row('Ort.', run.mean)}</tfoot>
        </table>
      </div>
      {run.marks[8] == null && <small>5. basış eksik. Uçuş ve frekans ortalamaları ilk 3 adıma ait.</small>}
    </>
  );
}

function SprintTrial({ ath, athletes, days, updAth, validated, close }) {
  const today = fmt(new Date());
  const runs = (date) => days.find((d) => d.date === date)?.sprintAccel.trials || {};
  const free = (date) => [1, 2, 3].find((n) => !runs(date)[n]) || 1;
  const [date, setDate] = useState(today);
  const [trial, setTrial] = useState(() => free(today));
  const [leg, setLeg] = useState(() => String(runs(today)[1]?.legCm ?? ''));
  const [five, setFive] = useState('');
  const [ten, setTen] = useState('');
  const [file, setFile] = useState(null);
  const [review, setReview] = useState(false);
  const [editInfo, setEditInfo] = useState(false);
  const exists = runs(date)[trial];
  const cancel = () => {
    if (!file || confirm('Kaydedilmemiş kare işaretleri silinsin mi?')) close('');
  };
  const save = (run) => {
    if (exists && !confirm(date + ' tarihli ' + trial + '. denemenin ölçümleri değiştirilsin mi?')) return;
    const blank = { ...makeTest(), date, year: parseD(date).getFullYear(), battery: [] };
    updAth(ath.id, (a) => ({ tests: SprintTiming.save(a.tests, blank, trial, run) }));
    close(date + ' · ' + trial + '. deneme kaydedildi.', { date, trial, file: file.data, id: file.id });
  };
  const numeric = (label, value, setter, placeholder) => (
    <label>
      {label}
      <input
        inputMode="decimal"
        placeholder={placeholder}
        value={value}
        onChange={(e) => setter(e.target.value)}
      />
    </label>
  );
  const number = (s) => (/^\d+(?:[.,]\d+)?$/.test(s.trim()) ? Number(s.replace(',', '.')) : NaN);
  return (
    <>
      <div className="sa-stage">
        {['Video', 'Ölçüm', 'Kontrol'].map((name, i) => {
          const step = review ? 2 : file ? 1 : 0;
          return (
            <span
              key={i}
              aria-current={i === step ? 'step' : undefined}
              className={i <= step ? 'sa-done' : ''}
            >
              {i < step ? '✓' : i + 1} {name}
            </span>
          );
        })}
      </div>
      <div className="sa-title">
        <button className="sa-quiet" aria-expanded={editInfo} onClick={() => setEditInfo(!editInfo)}>
          {date || 'Tarih seç'} · {trial}. deneme <span>{editInfo ? 'Kapat' : 'Düzenle'}</span>
        </button>
        <button className="sa-quiet" onClick={cancel}>
          İptal
        </button>
      </div>
      {editInfo && (
        <>
          <div className="sp-grid">
            <label>
              Test tarihi
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setTrial(free(e.target.value));
                }}
              />
            </label>
            <label>
              Deneme
              <select value={trial} onChange={(e) => setTrial(Number(e.target.value))}>
                {[1, 2, 3].map((n) => (
                  <option key={n} value={n}>
                    {n} / 3{runs(date)[n] ? ' · kayıtlı' : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </>
      )}
      {exists && <p role="alert">Bu deneme kayıtlı. Kaydederken değiştirmek için onay istenecek.</p>}
      <label className={'sa-upload' + (file ? ' sa-chosen' : '')} hidden={review}>
        <svg
          viewBox="0 0 24 24"
          width="26"
          height="26"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <rect x="2" y="4" width="20" height="16" rx="3" />
          <path d="M10 8l6 4-6 4z" strokeLinejoin="round" />
        </svg>
        <b>{file ? file.data.name : 'Video seç'}</b>
        <span>{file ? 'Değiştir' : 'MP4 veya MOV · Video cihazda kalır'}</span>
        <input
          type="file"
          aria-label="Deneme videosu"
          accept="video/mp4,video/quicktime,.mov,.mp4,.m4v"
          onChange={(e) => {
            const next = e.target.files[0];
            if (next) {
              setReview(false);
              setFile({ data: next, id: crypto.randomUUID() });
            }
          }}
        />
      </label>
      {file && (
        <>
          <div className="sa-fields" hidden={review && !editInfo}>
            {numeric('Bacak boyu (cm)', leg, setLeg, 'cm')}
            {numeric('0–10 m (s)', ten, setTen, 'Saniye')}
            {numeric('0–5 m (s)', five, setFive, 'Varsa')}
          </div>
          <SprintFrameEditor
            key={file.id}
            file={file.data}
            date={date}
            save={save}
            preview={(run) => {
              const tests = SprintTiming.save(ath.tests, { date }, trial, run);
              return (
                <SprintAthleteCard
                  preview
                  ath={{ ...ath, tests }}
                  athletes={athletes}
                  day={tests.find((t) => t.date === date && t.sprintAccel)}
                />
              );
            }}
            validated={validated}
            onReview={setReview}
            retry={() => {
              setReview(false);
              setFile({ ...file, id: crypto.randomUUID() });
            }}
            legCm={number(leg)}
            t5={five.trim() ? number(five) : null}
            t10={number(ten)}
          />
        </>
      )}
      {!review && (
        <>
          {' '}
          <details className="sa-help">
            <summary>Çekim rehberi</summary>
            <p>
              Telefonu yatay tut, tripoda kalça yüksekliğinde sabitle. Yaklaşık 2,5 m hizasından koşu hattına
              dik ve tam yandan çek. Uzaklığı −1 m ile 6 m arası kadrajı dolduracak şekilde ayarla.
            </p>
            <p>
              Koşu çizgisinde 0, 3 ve 6 m’ye düz bant yapıştır. Çıkış ve ilk beş basış boyunca tüm vücut
              görünsün. İyi ışıkta tercihen 240 fps, en az 120 fps kullan. Telefondaki orijinali seç.
              Mesajlaşma uygulamaları kare hızını düşürebilir.
            </p>
            <p>
              İlk fotoselin 0,5 m gerisinden ayakta iki nokta çıkışı yap. Üç deneme arasında 2–3 dakika tam
              dinlen.
            </p>
          </details>
        </>
      )}
    </>
  );
}

function SprintFrameEditor({ file, date, save, onReview, retry, legCm, t5, t10, validated, preview }) {
  const worker = useRef(null),
    canvas = useRef(null),
    requested = useRef(0);
  const [clip, setClip] = useState(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [fps, setFps] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [manual, setManual] = useState(false);
  const [slot, setSlot] = useState(0);
  const [retape, setRetape] = useState(false);
  const [foot, setFoot] = useState(null);
  const [target, setTarget] = useState(0);
  const [shown, setShown] = useState(null);
  const [marks, setMarks] = useState(() => Array(9).fill(null));
  const [reviewed, setReviewed] = useState(false);
  const analysis = useRef(null),
    poses = useRef(null);
  const [auto, setAuto] = useState(null);
  const [blind, setBlind] = useState(false);
  const [reference, setReference] = useState(null);
  const [busy, setBusy] = useState(null);
  const [failure, setFailure] = useState('');
  const [overlay, setOverlay] = useState(true);
  const overlayOn = useRef(true);
  const [line, setLine] = useState([]);
  const [skip, setSkip] = useState(false);
  const [flips, setFlips] = useState([]);
  const markers = useRef([]),
    changes = useRef([]),
    source = useRef(null);
  const [pickError, setPickError] = useState('');
  useEffect(() => () => analysis.current?.terminate(), []);

  useEffect(() => {
    let w;
    const fail = (message) => {
      w?.terminate();
      worker.current = null;
      setError(message);
    };
    try {
      w = new Worker('sprint-frames.js?v=3');
      worker.current = w;
      w.onerror = () =>
        fail('Video okuyucu başlatılamadı. Sayfayı yenile ve güncel bir tarayıcıda tekrar dene.');
      w.onmessage = ({ data }) => {
        if (data.error) return fail(data.error);
        if (data.progress != null) return setProgress(data.progress);
        if (data.pts) {
          try {
            const movie = SprintTiming.timeline(data.pts, data.timescale);
            setClip(movie);
            setFps(String(+movie.fileFps.toFixed(3)));
          } catch (e) {
            fail(e.message);
          }
          return;
        }
        const { frame, bitmap } = data;
        try {
          if (frame !== requested.current || !canvas.current) return;
          const c = canvas.current;
          c.width = bitmap.width;
          c.height = bitmap.height;
          c.style.setProperty('--video-ratio', String(c.width / c.height));
          c.getContext('2d').drawImage(bitmap, 0, 0);
          if (overlayOn.current && poses.current)
            sprintDrawPose(c, SprintGeometry.corrected(poses.current[frame], frame, changes.current));
          if (frame === 0 && markers.current.length) {
            const ctx = c.getContext('2d');
            const r = Math.max(4, c.width / 85);
            ctx.textAlign = 'center';
            ctx.font = 'bold ' + r * 1.6 + 'px sans-serif';
            for (let i = 0; i < markers.current.length; i += 2) {
              const x = markers.current[i],
                y = markers.current[i + 1];
              ctx.beginPath();
              ctx.arc(x, y, r * 0.55, 0, Math.PI * 2);
              ctx.lineWidth = r * 0.25;
              ctx.strokeStyle = '#111';
              ctx.fillStyle = '#ffda69';
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = '#111';
              ctx.fillRect(x - r * 2, y - r * 3, r * 4, r * 2);
              ctx.fillStyle = '#fff';
              ctx.fillText(i * 1.5 + ' m', x, y - r * 1.45);
            }
          }
          setShown(frame);
        } finally {
          bitmap.close();
        }
      };
      w.postMessage({ file });
    } catch {
      fail('Video okuyucu başlatılamadı. Siteyi güncel bir tarayıcıda HTTPS üzerinden aç.');
    }
    return () => {
      w?.terminate();
      worker.current = null;
    };
  }, [file]);

  // Wait until React has mounted the canvas before requesting the first bitmap.
  useEffect(() => {
    if (clip) worker.current?.postMessage({ frame: 0 });
  }, [clip]);
  if (error)
    return (
      <p role="alert">
        {error} <button onClick={retry}>Tekrar dene</button>
      </p>
    );
  if (!clip)
    return (
      <p role="status">
        Video okunuyor… <progress value={progress} max="1" />
      </p>
    );
  const jump = (i) => {
    const frame = Math.min(clip.count - 1, Math.max(0, i));
    requested.current = frame;
    setTarget(frame);
    worker.current?.postMessage({ frame });
  };
  const ready = target === shown && busy === null;
  const assign = (slot, i) => {
    setSlot(slot);
    setMarks(marks.map((x, n) => (n === slot ? i : x)));
    setReviewed(false);
  };
  const markLine = (next) => {
    try {
      if (next.length === 6) {
        const c = SprintGeometry.calibration(next);
        if (source.current && c.dir !== source.current.dir)
          throw Error('Bant sırası koşu yönüyle uyuşmuyor.');
      }
      setPickError('');
      setLine(next);
      markers.current = next;
      setSkip(false);
      setReviewed(false);
      jump(0);
    } catch (e) {
      setPickError(e.message);
    }
  };
  const pick = (e) => {
    if (!ready || shown !== 0 || line.length === 6 || skip) return;
    const c = canvas.current,
      r = c.getBoundingClientRect(),
      k = Math.min(r.width / c.width, r.height / c.height);
    const x = (e.clientX - r.left - r.width / 2) / k + c.width / 2,
      y = (e.clientY - r.top - r.height / 2) / k + c.height / 2;
    if (x >= 0 && x < c.width && y >= 0 && y < c.height) markLine([...line, x, y]);
  };
  const flip = () => {
    const next = flips.includes(shown)
      ? flips.filter((n) => n !== shown)
      : [...flips, shown].sort((a, b) => a - b);
    changes.current = next;
    setFlips(next);
    setReviewed(false);
    jump(shown);
  };
  const eventLabel = (n) => Math.floor(n / 2) + 1 + (n % 2 ? '. kalkış' : '. basış');
  const suspect = (n) => {
    const frame = poses.current?.[marks[n]];
    return (auto?.scores[n] != null && auto.scores[n] < SprintDetection.low) || frame?.swap || frame?.overlap;
  };
  const event = (n) => {
    const m = marks[n],
      score = auto?.scores[n];
    return (
      <button
        type="button"
        key={n}
        className={'sa-pin' + (suspect(n) ? ' sa-low' : '')}
        aria-label={eventLabel(n) + (m == null ? 'ı işaretle' : ' karesine git')}
        title={score != null ? 'İlk önerinin güveni ' + score + '/100' : undefined}
        aria-pressed={slot === n}
        disabled={!ready}
        onClick={() => {
          setSlot(n);
          if (m == null) assign(n, shown);
          else jump(m);
        }}
      >
        {m == null ? '+ Ekle' : '#' + (m + 1)}
        {suspect(n) && <span aria-label="Düşük güven"> ⚠</span>}
      </button>
    );
  };
  const capture = SprintRules.num(fps);
  const calibrated = line.length === 6 || skip || capture < 120;
  let run, why;
  try {
    run = SprintTiming.measure(clip, { fps: capture, confirmed, foot, legCm, t5, t10, marks });
    if (poses.current)
      run.geometry = SprintGeometry.measure(
        run,
        poses.current,
        source.current.dir,
        capture < 120 ? [] : line,
        flips,
      );
    if (!date) why = 'Test tarihini gir.';
    if (blind && !reference && marks[8] == null) why = 'Kör doğrulama için 5. basışı da işaretle.';
  } catch (e) {
    why = e.message;
  }
  const stop = () => {
    analysis.current?.terminate();
    analysis.current = null;
    setBusy(null);
  };
  const start = () => {
    if (analysis.current || !confirmed || !ready) return;
    setFailure('');
    if (!(capture > 0) || capture < clip.fileFps * 0.99 || clip.gaps.length) {
      setFailure(
        clip.gaps.length
          ? 'Düzensiz kare aralıkları var. Orijinal, sabit hızlı videoyu seç.'
          : 'Çekim hızı dosya hızından düşük. Gerçek çekim hızını kontrol et.',
      );
      return;
    }
    if (
      capture >= 120 &&
      !blind &&
      marks.some((m) => m != null) &&
      !confirm('İşaretler otomatik önerilerle değiştirilsin mi?')
    )
      return;
    const fail = (message) => {
      stop();
      setFailure(message);
    };
    try {
      const w = new Worker('sprint-frames.js?v=3');
      analysis.current = w;
      setBusy(0);
      w.onerror = () => fail('Analiz başlatılamadı. Tarayıcıyı güncelle veya kareleri elle işaretle.');
      w.onmessage = ({ data }) => {
        if (analysis.current !== w) return;
        if (data.error) return fail(data.error);
        if (data.processed) return setBusy(data.processed);
        if (!data.raw) return;
        try {
          if (data.raw.length !== clip.count) throw Error('Video kareleri eksik.');
          const { frames } = SprintMath.track(data.raw, data.w, data.h);
          SprintDetection.camera(data.views);
          const size = SprintDetection.quality(frames, data.w, data.h, capture);
          const dir = SprintGeometry.direction(frames, data.w);
          if (!dir) throw Error('Koşu yönü belirlenemedi. Yandan, sabit kamera ile çek.');
          if (capture >= 120 && line.length && SprintGeometry.calibration(line)?.dir !== dir)
            throw Error('Bant sırası koşu yönüyle uyuşmuyor. Kalibrasyonu sıfırla ve 0 m bandından başla.');
          const result = capture >= 120 ? SprintDetection.detect(frames, data.w, data.h, capture) : null;
          poses.current = SprintDetection.smooth(frames, size, capture);
          source.current = { dir, key: data.key, initial: line };
          setAuto(result);
          setSlot(0);
          onReview(true);
          if (blind) setReference({ clip: data.key, foot, marks: marks.slice() });
          else if (result) {
            setFoot(result.foot);
            setMarks(result.marks.slice());
          }
          setReviewed(false);
          jump((blind || !result ? marks[0] : result.marks[0]) ?? 0);
          stop();
        } catch (e) {
          fail(e.message);
        }
      };
      w.postMessage({ file, analyze: true, fps: capture });
    } catch {
      fail('Analiz başlatılamadı. Kareleri elle işaretleyebilirsin.');
    }
  };
  const adjusted =
    auto &&
    (flips.length > 0 ||
      line !== source.current.initial ||
      foot !== auto.foot ||
      marks.some((m, i) => m !== auto.marks[i]));
  const confident =
    auto &&
    auto.scores.every((s) => s >= SprintDetection.low) &&
    run?.geometry?.scores.every((s) => s >= SprintDetection.low);
  const requireReview = !validated || capture !== 240 || !confident || adjusted || blind;
  const saveResult = () => {
    const final = poses.current
      ? { ...run, clip: source.current.key, samples: SprintGeometry.pack(run, poses.current, flips) }
      : run;
    if (!auto) return save(final);
    // An incomplete prediction has no derived numbers. Never use corrected
    // frames to fill it in or score it against the reference.
    let original = auto;
    if (auto.foot !== null && auto.marks.slice(0, 8).every((m) => m != null)) {
      const { steps, mean } = SprintTiming.measure(clip, {
        fps: capture,
        confirmed,
        foot: auto.foot,
        marks: auto.marks,
        legCm,
        t5,
        t10,
      });
      const geometry = SprintGeometry.measure(
        { ...run, marks: auto.marks, foot: auto.foot },
        poses.current,
        source.current.dir,
        source.current.initial,
        [],
      );
      original = { ...auto, steps, mean, geometry };
    }
    save({ ...final, auto: original, ...(reference && { reference }) });
  };
  const analyzed = !!poses.current;
  const marking = analyzed || manual || blind;
  const referenceStep = blind && !reference;
  const canAnalyze = !analyzed && (!manual || referenceStep);
  const prompt = !date
    ? 'Tarih seç.'
    : !(legCm > 0)
      ? 'Bacak boyunu gir.'
      : !(t10 > 0)
        ? '0–10 m fotosel süresini gir.'
        : t5 !== null && !(t5 > 0 && t5 < t10)
          ? '0–5 m süresini kontrol et.'
          : !confirmed
            ? 'Çekim hızını onayla.'
            : !calibrated
              ? 'Üç bandı işaretle veya mesafeleri atla.'
              : '';
  const showTape = capture >= 120 && (!analyzed || retape);
  const issue = marks.findIndex((m, n) => suspect(n) || (m == null && (n < 8 || !!auto)));
  const done = run && !why && (!requireReview || reviewed) && !referenceStep;
  return (
    <>
      {!analyzed && (
        <div className="sa-input">
          <label>
            Çekim hızı (fps)
            <input
              type="number"
              min="1"
              step="any"
              value={fps}
              disabled={busy != null}
              onChange={(e) => {
                setFps(e.target.value);
                setBlind(false);
                setFailure('');
                setConfirmed(false);
                setReviewed(false);
              }}
            />
          </label>
          <div>
            <label>
              <input
                type="checkbox"
                checked={confirmed}
                disabled={!(capture > 0) || busy != null}
                onChange={(e) => {
                  setConfirmed(e.target.checked);
                  setReviewed(false);
                }}
              />
              Çekim hızını onaylıyorum
            </label>
            <small>Dosya {sprintNum(clip.fileFps, 2)} fps · Ağır çekimde kamera ayarını kullan.</small>
          </div>
        </div>
      )}
      {capture > 0 && capture < 120 && (
        <p className="sa-warning">120 fps altında yalnızca düşük güvenli açılar gösterilir.</p>
      )}
      {busy !== null && (
        <div className="sa-analysis">
          <div className="sa-title" role="status">
            <b>{busy ? 'Kareler işleniyor · ' + busy + ' / ' + clip.count : 'MediaPipe Heavy yükleniyor…'}</b>
            <button onClick={stop}>Durdur</button>
          </div>
          <progress aria-label="Analiz ilerlemesi" max={clip.count} value={busy || undefined} />
        </div>
      )}
      {failure && <p role="alert">{failure}</p>}
      <fieldset disabled={busy !== null}>
        {analyzed && (
          <div className="sa-title">
            <b>
              {auto
                ? auto.marks.filter((n) => n != null).length + ' / 9 kare bulundu'
                : 'Kareleri elle işaretle'}
            </b>
            {auto && issue >= 0 && (
              <button
                className="sa-flag"
                onClick={() => {
                  setSlot(issue);
                  if (marks[issue] != null) jump(marks[issue]);
                }}
              >
                {marks[issue] == null ? 'Eksik kare' : '⚠ Düşük güven'} · {eventLabel(issue)}
              </button>
            )}
          </div>
        )}
        {referenceStep && (
          <p>Modeli görmeden ilk ayağı ve dokuz kareyi işaretle. Onaydan sonra analizi başlat.</p>
        )}
        <div
          className={'sa-review' + (marking ? '' : ' sa-setup')}
          onKeyDown={(e) => {
            if (
              !marking ||
              !['ArrowLeft', 'ArrowRight'].includes(e.key) ||
              e.altKey ||
              e.ctrlKey ||
              e.metaKey
            )
              return;
            e.preventDefault();
            jump(requested.current + (e.key === 'ArrowRight' ? 1 : -1));
          }}
        >
          <div>
            {showTape && (
              <div className="sa-tape">
                <div className="sa-title">
                  <b>
                    {skip
                      ? 'Mesafeler kapalı'
                      : line.length === 6
                        ? '✓ 0 · 3 · 6 m'
                        : 'İlk karede ' + line.length * 1.5 + ' m bandına dokun'}
                  </b>
                  {shown !== 0 && <button onClick={() => jump(0)}>İlk kare</button>}
                  {(line.length > 0 || skip) && (
                    <button
                      className="sa-quiet"
                      aria-label="Kalibrasyonu sıfırla"
                      onClick={() => markLine([])}
                    >
                      Sıfırla
                    </button>
                  )}
                  {analyzed && calibrated && (
                    <button
                      onClick={() => {
                        setRetape(false);
                        jump(marks[slot] ?? 0);
                      }}
                    >
                      Bitti
                    </button>
                  )}
                </div>
                {!skip && line.length < 6 && (
                  <div className="sa-ticks" aria-label="Bant sırası">
                    {[0, 3, 6].map((n, i) => (
                      <span className={i <= line.length / 2 ? 'sa-done' : ''} key={i}>
                        {i < line.length / 2 ? '✓ ' : ''}
                        {n} m
                      </span>
                    ))}
                  </div>
                )}
                {pickError && <small role="alert">{pickError}</small>}
              </div>
            )}
            <canvas
              ref={canvas}
              tabIndex={0}
              aria-label="Video karesi"
              data-frame={shown}
              className={shown === 0 && showTape && !calibrated ? 'sa-pick' : ''}
              onClick={showTape ? pick : undefined}
            />
            {showTape && !calibrated && (
              <button
                className="sa-quiet"
                onClick={() => {
                  markLine([]);
                  setSkip(true);
                }}
              >
                Bant yok · mesafeleri atla
              </button>
            )}
            {marking && (
              <>
                <div className="sp-line sa-nav">
                  <button disabled={target === 0} onClick={() => jump(target - 1)} aria-label="Önceki kare">
                    ←
                  </button>
                  <span role="status">
                    {ready ? 'Kare ' + (shown + 1) + ' / ' + clip.count : 'Kare açılıyor…'}
                  </span>
                  <button
                    disabled={target === clip.count - 1}
                    onClick={() => jump(target + 1)}
                    aria-label="Sonraki kare"
                  >
                    →
                  </button>
                </div>
                <input
                  aria-label="Kare seç"
                  type="range"
                  min={0}
                  max={clip.count - 1}
                  value={target}
                  onChange={(e) => jump(Number(e.target.value))}
                />
              </>
            )}
          </div>
          {marking && (
            <div>
              <div className="sa-foot">
                İlk basış
                {[0, 1].map((k) => (
                  <button
                    key={k}
                    aria-pressed={foot === k}
                    onClick={() => {
                      setFoot(k);
                      setReviewed(false);
                    }}
                  >
                    {sprintFoot(k)}
                  </button>
                ))}
                {analyzed && (
                  <button aria-pressed={flips.includes(shown)} disabled={!ready} onClick={flip}>
                    Bacakları değiştir
                  </button>
                )}
              </div>
              <div className="sa-events">
                <span>Adım</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <b key={n}>
                    {n}
                    {foot != null && <small>{sprintFoot((foot + n - 1) % 2)}</small>}
                  </b>
                ))}
                <b>Basış</b>
                {[0, 2, 4, 6, 8].map(event)}
                <b>Kalkış</b>
                {[1, 3, 5, 7].map(event)}
                {marks[8] != null ? (
                  <button aria-label="Temizle" title="Beşinci basışı temizle" onClick={() => assign(8, null)}>
                    ×
                  </button>
                ) : (
                  <span>—</span>
                )}
              </div>
              <div className="sa-change">
                <div>
                  <b>{eventLabel(slot)}</b>
                  {auto?.scores[slot] != null && (
                    <small className={suspect(slot) ? 'sa-warning' : ''}>Güven {auto.scores[slot]}/100</small>
                  )}
                </div>
                {auto?.marks[slot] != null && auto.marks[slot] !== marks[slot] && (
                  <button onClick={() => jump(auto.marks[slot])}>Öneri #{auto.marks[slot] + 1}</button>
                )}
                {marks[slot] != null && (
                  <button
                    aria-label={eventLabel(slot) + 'ı işaretle'}
                    disabled={!ready || shown === marks[slot]}
                    onClick={() => assign(slot, shown)}
                  >
                    Bu kareyi kullan
                  </button>
                )}
              </div>
              <small>
                {marks.some((m) => m != null)
                  ? 'Numaraya dokun, oklarla düzelt ve bu kareyi kullan.'
                  : 'Oklarla kareyi bul. İlgili basış veya kalkış için + Ekle’ye dokun.'}
              </small>
              {analyzed && (
                <details className="sa-tools">
                  <summary>Görüntü ve düzeltme</summary>
                  <div className="sp-line">
                    <label>
                      <input
                        type="checkbox"
                        checked={overlay}
                        onChange={(e) => {
                          overlayOn.current = e.target.checked;
                          setOverlay(e.target.checked);
                          jump(target);
                        }}
                      />
                      İskeleti göster
                    </label>
                    {capture >= 120 && (
                      <button
                        onClick={() => {
                          setRetape(true);
                          jump(0);
                        }}
                      >
                        Bantları düzenle
                      </button>
                    )}
                    <button
                      onClick={() => {
                        if (confirm('Analiz ve işaretler sıfırlansın mı?')) retry();
                      }}
                    >
                      Baştan başla
                    </button>
                    {flips.map((n) => (
                      <button key={n} onClick={() => jump(n)}>
                        ⇄ #{n + 1}
                      </button>
                    ))}
                  </div>
                  <small>
                    Basış (TD) ayağın yere değdiği, kalkış (TO) yerden ayrıldığı ilk karedir. Sarı sol, mavi
                    sağ bacaktır. Bacak değişimi seçilen kareden itibaren geçerlidir. Aynı karede tekrar
                    dokunarak geri al. Güven puanı ilk öneriye aittir.
                  </small>
                </details>
              )}
            </div>
          )}
        </div>
        {!analyzed && busy == null && (
          <div className="sa-modes">
            <button
              className="sa-quiet"
              aria-pressed={manual}
              onClick={() => {
                setManual(!manual);
                setBlind(false);
                setReviewed(false);
                jump(0);
              }}
            >
              {manual ? 'Otomatik analize dön' : 'Elle işaretle'}
            </button>
            {capture === 240 && (
              <label>
                <input
                  type="checkbox"
                  checked={blind}
                  onChange={(e) => {
                    setBlind(e.target.checked);
                    setManual(false);
                    setReviewed(false);
                  }}
                />
                Bağımsız doğrulama
              </label>
            )}
          </div>
        )}
        {marking && (
          <>
            {run && (
              <details className="sa-tools" open={!auto}>
                <summary>Adım ölçümleri</summary>
                <SprintIntervals run={run} />
                <SprintAngles run={run} />
              </details>
            )}
            {why && <p role="status">{why}</p>}
          </>
        )}
        {busy == null && (
          <>
            <div className="sa-submit">
              {marking && requireReview && (
                <label>
                  <input
                    type="checkbox"
                    checked={reviewed}
                    disabled={!!why || !ready}
                    onChange={(e) => setReviewed(e.target.checked)}
                  />
                  Kareleri kontrol ettim
                </label>
              )}
              {canAnalyze && !marking && (
                <small role="status">{prompt || 'Video bu cihazda analiz edilir.'}</small>
              )}
              {canAnalyze ? (
                <button
                  className="sp-main"
                  disabled={!ready || !!prompt || (referenceStep && (!reviewed || !!why))}
                  onClick={start}
                >
                  Analiz et
                </button>
              ) : (
                <button className="sp-main" disabled={!done || !ready} onClick={saveResult}>
                  Denemeyi kaydet
                </button>
              )}
            </div>
          </>
        )}
      </fieldset>
      {done && marking && preview(auto ? { ...run, auto } : run)}
    </>
  );
}
