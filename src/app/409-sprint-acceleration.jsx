// The legacy panel owns the archive and optional text generation. Mount it
// only when the coach explicitly opens the other sprint tools.
function SprintWorkspace(props) {
  const { ath, updAth } = props;
  const [legacy, setLegacy] = useState(false);
  const [validation, setValidation] = useState(false);
  const stats = useMemo(() => {
    const roster = [ath, ...(props.athletes || []).filter(a => a.id !== ath.id)];
    return SprintDetection.validation(roster.flatMap(a => (a.tests || [])
      .flatMap(t => Object.entries(t.sprintAccel?.trials || {}).map(([n,trial]) => ({
        ...trial, label: (a.name || 'Sporcu') + ' · ' + t.date + ' · ' + n + '. deneme',
      })))));
  }, [ath, props.athletes]);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState('');
  const denied = ath.videoConsent === 'no';
  const days = (ath.tests || []).filter(t => t.sprintAccel?.v === 1)
    .sort((a, b) => b.date.localeCompare(a.date));
  if (validation) return <SprintValidation stats={stats} back={() => setValidation(false)} />;
  if (legacy) return (
    <>
      <button className="btn" onClick={() => setLegacy(false)}>← 0–10 m ivmelenme</button>
      <SprintPanel {...props} />
    </>
  );
  return (
    <section className="sprint-panel sp-accel">
      <div className="sp-line">
        <h3>Sprint analizi · 0–10 m</h3>
        {!editing && <button onClick={() => setValidation(true)}>Doğrulama</button>}
        {!editing && !denied && <button className="sp-main" onClick={() => {
          setEditing(true);
          setSaved('');
        }}>Yeni deneme</button>}
      </div>
      <div className="sa-sub">{ath.name} · İlk 4 adım</div>
      {denied ? <p role="alert">Bu sporcu için video analizi izni verilmemiş.</p> :
        ath.videoConsent !== 'yes' && <p>Çekimden önce video analiz iznini al ve sporcu profiline işle.</p>}
      {editing && !denied ? (
        <SprintTrial ath={ath} days={days} updAth={updAth} validated={stats.passed} close={note => {
          setEditing(false);
          setSaved(note);
        }} />
      ) : (
        <>
          {saved && <p role="status">{saved}</p>}
          {!days.length && <p>Yandan çekilmiş bir video seç, çekim hızını onayla ve Analiz et düğmesine bas.</p>}
          {days.map(day => (
            <div key={day.id} className="sa-day">
              <h4>{day.date}</h4>
              {Object.entries(day.sprintAccel.trials).map(([number, r]) =>
                <details key={number}>
                  <summary>Deneme {number} · 0–10 m <b>{sprintNum(r.t10, 2)} s</b> · {r.fps} fps</summary>
                  <p>0–5 m {r.t5 == null ? '—' : sprintNum(r.t5, 2) + ' s'} · Bacak {sprintNum(r.legCm)} cm · İlk basış {sprintFoot(r.foot)}</p>
                  <SprintIntervals run={r} />
                  <SprintPredictions run={r} />
                  <small>Basış / kalkış kareleri · {[0,2,4,6].map(n => (r.marks[n]+1) + ' / ' + (r.marks[n+1]+1)).join(' · ')}
                    {r.marks[8] != null && ' · 5. basış ' + (r.marks[8]+1)}</small>
                </details>
              )}
            </div>
          ))}
          <div className="sp-line">
            <button onClick={() => setLegacy(true)}>Diğer sprint analizleri ve arşiv</button>
          </div>
        </>
      )}
    </section>
  );
}

function SprintIntervals({ run }) {
  if (run.fps < 120)
    return <p>120 fps altında videodan süre ve frekans gösterilmez.</p>;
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
          <thead><tr><th>Adım</th><th>Temas (ms)</th><th>Uçuş (ms)</th><th>Frekans (Hz)</th></tr></thead>
          <tbody>{run.steps.map((s, i) => row((i + 1) + ' · ' + sprintFoot((run.foot + i) % 2), s))}</tbody>
          <tfoot>{row('Ort.', run.mean)}</tfoot>
        </table>
      </div>
      {run.marks[8] == null && <small>5. basış eksik. Uçuş ve frekans ortalamaları ilk 3 adıma ait.</small>}
    </>
  );
}

function SprintTrial({ ath, days, updAth, validated, close }) {
  const today = fmt(new Date());
  const runs = (date) => days.find((d) => d.date === date)?.sprintAccel.trials || {};
  const free = (date) => [1, 2, 3].find((n) => !runs(date)[n]) || 1;
  const [date, setDate] = useState(today);
  const [trial, setTrial] = useState(() => free(today));
  const [leg, setLeg] = useState(() => String(runs(today)[1]?.legCm ?? ''));
  const [five, setFive] = useState('');
  const [ten, setTen] = useState('');
  const [file, setFile] = useState(null);
  const exists = runs(date)[trial];
  const save = (run) => {
    if (exists && !confirm(date + ' tarihli ' + trial + '. denemenin ölçümleri değiştirilsin mi?')) return;
    const blank = { ...makeTest(), date, year: parseD(date).getFullYear(), battery: [] };
    updAth(ath.id, (a) => ({ tests: SprintTiming.save(a.tests, blank, trial, run) }));
    close(date + ' · ' + trial + '. deneme kaydedildi.');
  };
  const numeric = (label, value, setter) => (
    <label>
      {label}
      <input inputMode="decimal" value={value} onChange={(e) => setter(e.target.value)} />
    </label>
  );
  const number = (s) => (/^\d+(?:[.,]\d+)?$/.test(s.trim()) ? Number(s.replace(',', '.')) : NaN);
  return (
    <>
      <details className="sa-help">
        <summary>Çekim rehberi</summary>
        <p>
          Kamerayı tripoda, kalça yüksekliğine sabitle. Koşu çizgisine dik, 3 m hizasından yaklaşık 8 m uzakta
          çek.
        </p>
        <p>
          0, 3 ve 6 m noktalarını koni veya bantla işaretle. İlk 4 adımı ve tüm vücudu kadraja al. İyi ışıkta 240
          fps, en az 120 fps kullan.
        </p>
        <p>
          İlk fotoselin 0,5 m gerisinden ayakta iki nokta çıkışı yap. Üç deneme arasında 2–3 dakika tam dinlen.
        </p>
      </details>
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
        {numeric('Bacak boyu (cm)', leg, setLeg)}
        {numeric('0–5 m (s)', five, setFive)}
        {numeric('0–10 m (s)', ten, setTen)}
      </div>
      <small>Fotosel sürelerini saniye olarak gir. 0–5 m ölçülmediyse boş bırak.</small>
      {exists && <p role="alert">Bu deneme kayıtlı. Kaydederken değiştirmek için onay istenecek.</p>}
      <label className="sa-file">
        Deneme videosu · MP4 veya MOV
        <input
          type="file"
          accept="video/mp4,video/quicktime,.mov,.mp4,.m4v"
          onChange={(e) => {
            const next = e.target.files[0];
            if (next) setFile({ data: next, id: crypto.randomUUID() });
          }}
        />
      </label>
      <small>Video bu cihazda işlenir. Yalnızca sayısal ölçümler ve kare numaraları kaydedilir.</small>
      {file && (
        <SprintFrameEditor
          key={file.id}
          file={file.data}
          date={date}
          save={save}
          validated={validated}
          retry={() => setFile({ ...file, id: crypto.randomUUID() })}
          legCm={number(leg)}
          t5={five.trim() ? number(five) : null}
          t10={number(ten)}
        />
      )}
      <div className="sp-line">
        <button
          onClick={() => {
            if (!file || confirm('Kaydedilmemiş kare işaretleri silinsin mi?')) close('');
          }}
        >
          İptal
        </button>
      </div>
    </>
  );
}

function SprintFrameEditor({ file, date, save, retry, legCm, t5, t10, validated }) {
  const worker = useRef(null),
    canvas = useRef(null),
    requested = useRef(0);
  const [clip, setClip] = useState(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [fps, setFps] = useState('');
  const [confirmed, setConfirmed] = useState(false);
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
  useEffect(() => () => analysis.current?.terminate(), []);

  useEffect(() => {
    let w;
    const fail = (message) => {
      w?.terminate();
      worker.current = null;
      setError(message);
    };
    try {
      w = new Worker('sprint-frames.js?v=2');
      worker.current = w;
      w.onerror = () => fail('Video okuyucu başlatılamadı. Sayfayı yenile ve güncel bir tarayıcıda tekrar dene.');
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
          c.getContext('2d').drawImage(bitmap, 0, 0);
          if (overlayOn.current) sprintDrawPose(c, poses.current?.[frame]);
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
    setMarks(marks.map((x, n) => (n === slot ? i : x)));
    setReviewed(false);
  };
  const event = (n) => {
    const label = Math.floor(n / 2) + 1 + (n % 2 ? '. kalkış' : '. basış');
    const score = auto?.scores[n],
      original = auto?.marks[n];
    return (
      <div className="sa-event">
        <button disabled={!ready} aria-label={label + 'ı işaretle'} onClick={() => assign(n, shown)}>
          {marks[n] == null ? 'İşaretle' : 'Değiştir'}
        </button>
        {marks[n] != null && (
          <button aria-label={label + ' karesine git'} onClick={() => jump(marks[n])}>
            #{marks[n] + 1}
          </button>
        )}
        {original != null && (
          <button
            className={'sa-score' + (score < SprintDetection.low ? ' sa-low' : '')}
            aria-label={label + ' önerisine git'}
            onClick={() => jump(original)}
          >
            {marks[n] !== original && 'Öneri #' + (original + 1) + ' · '}
            {score < SprintDetection.low ? '⚠ Düşük güven' : 'Güven'} {score}/100
          </button>
        )}
        {auto && n < 8 && original == null && <small>Öneri yok</small>}
      </div>
    );
  };
  const capture = SprintRules.num(fps);
  let run, why;
  try {
    run = SprintTiming.measure(clip, { fps: capture, confirmed, foot, legCm, t5, t10, marks });
    if (!date) why = 'Test tarihini gir.';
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
    if (capture < 120 || capture < clip.fileFps * 0.99 || clip.gaps.length) {
      setFailure(
        clip.gaps.length
          ? 'Düzensiz kare aralıkları var. Orijinal, sabit hızlı videoyu seç.'
          : 'Çekim hızını kontrol et. Otomatik analiz en az 120 fps gerektirir.',
      );
      return;
    }
    if (!blind && marks.some((m) => m != null) && !confirm('İşaretler otomatik önerilerle değiştirilsin mi?'))
      return;
    const fail = (message) => {
      stop();
      setFailure(message);
    };
    try {
      const w = new Worker('sprint-frames.js?v=2');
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
          const result = SprintDetection.detect(frames, data.w, data.h, capture);
          poses.current = frames;
          setAuto(result);
          if (blind) setReference({ clip: data.key, foot, marks: marks.slice(0, 8) });
          else {
            setFoot(result.foot);
            setMarks(result.marks.slice());
          }
          setReviewed(false);
          jump((blind ? marks[0] : result.marks[0]) ?? 0);
          stop();
        } catch (e) {
          fail(e.message);
        }
      };
      w.postMessage({ file, analyze: true, fps: capture, reference: blind });
    } catch {
      fail('Analiz başlatılamadı. Kareleri elle işaretleyebilirsin.');
    }
  };
  const adjusted = auto && (foot !== auto.foot || marks.some((m, i) => m !== auto.marks[i]));
  const confident =
    auto &&
    auto.scores.slice(0, 8).every((s) => s >= SprintDetection.low) &&
    (marks[8] == null || auto.scores[8] >= SprintDetection.low);
  const requireReview = !validated || capture !== 240 || !confident || adjusted || blind;
  const saveResult = () => {
    if (!auto) return save(run);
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
      original = { ...auto, steps, mean };
    }
    save({ ...run, auto: original, ...(reference && { reference }) });
  };
  return (
    <>
      <div className="sa-input">
        <label>
          Çekim hızı (fps)
          <input
            type="number"
            min="1"
            step="any"
            value={fps}
            disabled={busy !== null || !!auto}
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
          <small>
            Dosya {sprintNum(clip.fileFps, 2)} fps · Ağır çekim 30 fps görünebilir. Kameradaki gerçek hızı kontrol
            et.
          </small>
          {capture > 0 && capture < 120 && <small>120 fps altında video süreleri ve frekans gösterilmez.</small>}
          <label>
            <input
              type="checkbox"
              checked={confirmed}
              disabled={!(capture > 0) || busy !== null || !!auto}
              onChange={(e) => {
                setConfirmed(e.target.checked);
                setReviewed(false);
              }}
            />
            Çekim hızını onaylıyorum
          </label>
        </div>
      </div>
      <div className="sa-analysis">
        {busy !== null ? (
          <>
            <div className="sp-line" role="status">
              <b>{busy ? 'İskelet çıkarılıyor · ' + busy + ' / ' + clip.count : 'MediaPipe Heavy yükleniyor…'}</b>
              <button onClick={stop}>Durdur</button>
            </div>
            <progress aria-label="Analiz ilerlemesi" max={clip.count} value={busy || undefined} />
          </>
        ) : auto ? (
          <>
            <div className="sp-line">
              <b>{auto.marks.slice(0, 8).filter((i) => i != null).length} / 8 kare bulundu</b>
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
              <button
                onClick={() => {
                  if (confirm('Analiz ve işaretleri sıfırlamak istiyor musun?')) retry();
                }}
              >
                Baştan başla
              </button>
            </div>
            <small>
              Sarı işaretli kareleri ve ayak sırasını kontrol et. Güven puanı bir doğruluk yüzdesi değildir. Eksik
              kareleri elle işaretle. İskelette sol taraf sarı, sağ taraf mavi.
            </small>
          </>
        ) : (
          <>
            <div className="sp-line">
              <button
                className="sp-main"
                disabled={!ready || !confirmed || !(capture >= 120) || (blind && (!reviewed || !!why))}
                onClick={start}
              >
                Analiz et
              </button>
              {capture === 240 && (
                <label>
                  <input
                    type="checkbox"
                    checked={blind}
                    onChange={(e) => {
                      setBlind(e.target.checked);
                      setReviewed(false);
                    }}
                  />
                  Bağımsız doğrulama
                </label>
              )}
            </div>
            {blind ? (
              <small>
                Önce sekiz kareyi elle işaretle ve onayla. Ardından Analiz et düğmesine bas. İlk işaretlerin
                referans olarak korunur.
              </small>
            ) : (
              <small>
                MediaPipe Heavy tüm kareleri bu cihazda işler. İstersen kareleri elle de işaretleyebilirsin.
              </small>
            )}
          </>
        )}
        {failure && <p role="alert">{failure}</p>}
      </div>
      <fieldset disabled={busy !== null}>
        <div className="sp-line">
          İlk basan ayak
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
        </div>
        <div
          className="sa-review"
          onKeyDown={(e) => {
            if (!['ArrowLeft', 'ArrowRight'].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
            e.preventDefault();
            jump(requested.current + (e.key === 'ArrowRight' ? 1 : -1));
          }}
        >
          <div>
            <canvas ref={canvas} tabIndex={0} aria-label="Video karesi" data-frame={shown} />
            <div className="sp-line sa-nav">
              <button disabled={target === 0} onClick={() => jump(target - 1)} aria-label="Önceki kare">
                ←
              </button>
              <span role="status">{ready ? 'Kare ' + (shown + 1) + ' / ' + clip.count : 'Kare açılıyor…'}</span>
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
            <small>
              Oklarla kare kare ilerle. Basış (TD) ayağın yere değdiği, kalkış (TO) yerden ayrıldığı ilk karedir.
            </small>
          </div>
          <div>
            <div className="sa-marks">
              <b>Adım</b>
              <b>Basış · TD</b>
              <b>Kalkış · TO</b>
              {[0, 1, 2, 3].map((k) => (
                <React.Fragment key={k}>
                  <span>
                    {k + 1}
                    {foot != null && <small>{sprintFoot((foot + k) % 2)}</small>}
                  </span>
                  {event(k * 2)}
                  {event(k * 2 + 1)}
                </React.Fragment>
              ))}
              <span>5</span>
              {event(8)}
              {marks[8] == null ? (
                <small>İsteğe bağlı</small>
              ) : (
                <button onClick={() => assign(8, null)}>Temizle</button>
              )}
            </div>
            <small>5. basış görünüyorsa işaretle. Kare numarasına dokunarak o ana dönebilirsin.</small>
          </div>
        </div>
      </fieldset>
      {run && <SprintIntervals run={run} />}
      {why && <p role="status">{why}</p>}
      <div className="sp-line">
        {requireReview && (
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
        <button
          className="sp-main"
          disabled={(requireReview && !reviewed) || !!why || !ready || (blind && !reference)}
          onClick={saveResult}
        >
          Denemeyi kaydet
        </button>
      </div>
    </>
  );
}
