// The legacy panel owns the archive and optional text generation. Mount it
// only when the coach explicitly opens the other sprint tools.
function SprintWorkspace(props) {
  const { ath, updAth } = props;
  const [legacy, setLegacy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState('');
  const denied = ath.videoConsent === 'no';
  const days = (ath.tests || []).filter(t => t.sprintAccel?.v === 1)
    .sort((a, b) => b.date.localeCompare(a.date));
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
        {!editing && !denied && <button className="sp-main" onClick={() => {
          setEditing(true);
          setSaved('');
        }}>Yeni deneme</button>}
      </div>
      <div className="sa-sub">{ath.name} · İlk 4 adım</div>
      {denied ? <p role="alert">Bu sporcu için video analizi izni verilmemiş.</p> :
        ath.videoConsent !== 'yes' && <p>Çekimden önce video analiz iznini al ve sporcu profiline işle.</p>}
      {editing && !denied ? (
        <SprintTrial ath={ath} days={days} updAth={updAth} close={note => {
          setEditing(false);
          setSaved(note);
        }} />
      ) : (
        <>
          {saved && <p role="status">{saved}</p>}
          {!days.length && <p>Yandan çekilmiş bir video seç, çekim hızını onayla ve basışlarla kalkışları işaretle.</p>}
          {days.map(day => (
            <div key={day.id} className="sa-day">
              <h4>{day.date}</h4>
              {Object.entries(day.sprintAccel.trials).map(([number, r]) =>
                <details key={number}>
                  <summary>Deneme {number} · 0–10 m <b>{sprintNum(r.t10, 2)} s</b> · {r.fps} fps</summary>
                  <p>0–5 m {r.t5 == null ? '—' : sprintNum(r.t5, 2) + ' s'} · Bacak {sprintNum(r.legCm)} cm · İlk basış {sprintFoot(r.foot)}</p>
                  <SprintIntervals run={r} />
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

function SprintTrial({ ath, days, updAth, close }) {
  const today = fmt(new Date());
  const runs = date => days.find(d => d.date === date)?.sprintAccel.trials || {};
  const free = date => [1,2,3].find(n => !runs(date)[n]) || 1;
  const [date, setDate] = useState(today);
  const [trial, setTrial] = useState(() => free(today));
  const [leg, setLeg] = useState(() => String(runs(today)[1]?.legCm ?? ''));
  const [five, setFive] = useState('');
  const [ten, setTen] = useState('');
  const [file, setFile] = useState(null);
  const exists = runs(date)[trial];
  const save = run => {
    if (exists && !confirm(date + ' tarihli ' + trial + '. denemenin ölçümleri değiştirilsin mi?')) return;
    const blank = { ...makeTest(), date, year: parseD(date).getFullYear(), battery: [] };
    updAth(ath.id, a => ({ tests: SprintTiming.save(a.tests, blank, trial, run) }));
    close(date + ' · ' + trial + '. deneme kaydedildi.');
  };
  const numeric = (label, value, setter) => (
    <label>{label}
      <input inputMode="decimal" value={value} onChange={e => setter(e.target.value)} />
    </label>
  );
  const number = s => /^\d+(?:[.,]\d+)?$/.test(s.trim()) ? Number(s.replace(',', '.')) : NaN;
  return (
    <>
      <details className="sa-help">
        <summary>Çekim rehberi</summary>
        <p>Kamerayı tripoda, kalça yüksekliğine sabitle. Koşu çizgisine dik, 3 m hizasından yaklaşık 8 m uzakta çek.</p>
        <p>0, 3 ve 6 m noktalarını koni veya bantla işaretle. İlk 4 adımı ve tüm vücudu kadraja al. İyi ışıkta 240 fps, en az 120 fps kullan.</p>
        <p>İlk fotoselin 0,5 m gerisinden ayakta iki nokta çıkışı yap. Üç deneme arasında 2–3 dakika tam dinlen.</p>
      </details>
      <div className="sp-grid">
        <label>Test tarihi
          <input type="date" value={date} onChange={e => {
            setDate(e.target.value);
            setTrial(free(e.target.value));
          }} />
        </label>
        <label>Deneme
          <select value={trial} onChange={e => setTrial(Number(e.target.value))}>
            {[1,2,3].map(n => <option key={n} value={n}>{n} / 3{runs(date)[n] ? ' · kayıtlı' : ''}</option>)}
          </select>
        </label>
        {numeric('Bacak boyu (cm)', leg, setLeg)}
        {numeric('0–5 m (s)', five, setFive)}
        {numeric('0–10 m (s)', ten, setTen)}
      </div>
      <small>Fotosel sürelerini saniye olarak gir. 0–5 m ölçülmediyse boş bırak.</small>
      {exists && <p role="alert">Bu deneme kayıtlı. Kaydederken değiştirmek için onay istenecek.</p>}
      <label className="sa-file">Deneme videosu · MP4 veya MOV
        <input type="file" accept="video/mp4,video/quicktime,.mov,.mp4,.m4v" onChange={e => {
          const next = e.target.files[0];
          if (next) setFile({ data: next, id: crypto.randomUUID() });
        }} />
      </label>
      <small>Video bu cihazda işlenir. Yalnızca sayısal ölçümler ve kare numaraları kaydedilir.</small>
      {file && <SprintFrameEditor key={file.id} file={file.data} date={date} save={save}
        retry={() => setFile({ ...file, id: crypto.randomUUID() })}
        legCm={number(leg)} t5={five.trim() ? number(five) : null} t10={number(ten)} />}
      <div className="sp-line">
        <button onClick={() => {
          if (!file || confirm('Kaydedilmemiş kare işaretleri silinsin mi?')) close('');
        }}>İptal</button>
      </div>
    </>
  );
}

function SprintFrameEditor({ file, date, save, retry, legCm, t5, t10 }) {
  const worker = useRef(null), canvas = useRef(null), requested = useRef(0);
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

  useEffect(() => {
    let w;
    const fail = message => {
      w?.terminate();
      worker.current = null;
      setError(message);
    };
    try {
      w = new Worker('sprint-frames.js?v=1');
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
          } catch (e) { fail(e.message); }
          return;
        }
        const { frame, bitmap } = data;
        try {
          if (frame !== requested.current || !canvas.current) return;
          const c = canvas.current;
          c.width = bitmap.width;
          c.height = bitmap.height;
          c.getContext('2d').drawImage(bitmap, 0, 0);
          setShown(frame);
        } finally { bitmap.close(); }
      };
      w.postMessage({ file });
    } catch { fail('Video okuyucu başlatılamadı. Siteyi güncel bir tarayıcıda HTTPS üzerinden aç.'); }
    return () => { w?.terminate(); worker.current = null; };
  }, [file]);

  // Wait until React has mounted the canvas before requesting the first bitmap.
  useEffect(() => {
    if (clip) worker.current?.postMessage({ frame: 0 });
  }, [clip]);
  if (error) return <p role="alert">{error} <button onClick={retry}>Tekrar dene</button></p>;
  if (!clip) return <p role="status">Video okunuyor… <progress value={progress} max="1" /></p>;
  const jump = i => {
    const frame = Math.min(clip.count - 1, Math.max(0, i));
    requested.current = frame;
    setTarget(frame);
    worker.current?.postMessage({ frame });
  };
  const ready = target === shown;
  const assign = (slot, i) => {
    setMarks(marks.map((x, n) => n === slot ? i : x));
    setReviewed(false);
  };
  const event = n => {
    const label = (Math.floor(n / 2) + 1) + (n % 2 ? '. kalkış' : '. basış');
    return (
      <div className="sa-event">
        <button disabled={!ready} aria-label={label + 'ı işaretle'} onClick={() => assign(n, shown)}>
          {marks[n] == null ? 'İşaretle' : 'Değiştir'}
        </button>
        {marks[n] != null && <button aria-label={label + ' karesine git'} onClick={() => jump(marks[n])}>
          #{marks[n]+1}
        </button>}
      </div>
    );
  };
  const capture = SprintRules.num(fps);
  let run, why;
  try {
    run = SprintTiming.measure(clip, { fps: capture, confirmed, foot, legCm, t5, t10, marks });
    if (!date) why = 'Test tarihini gir.';
  } catch (e) { why = e.message; }
  return (
    <>
      <div className="sa-input">
        <label>Çekim hızı (fps)
          <input type="number" min="1" step="any" value={fps} onChange={e => {
            setFps(e.target.value);
            setConfirmed(false);
            setReviewed(false);
          }} />
        </label>
        <div>
          <small>Dosya {sprintNum(clip.fileFps, 2)} fps · Ağır çekim 30 fps görünebilir. Kameradaki gerçek hızı kontrol et.</small>
          {capture > 0 && capture < 120 && <small>120 fps altında video süreleri ve frekans gösterilmez.</small>}
          <label><input type="checkbox" checked={confirmed} disabled={!(capture > 0)}
            onChange={e => { setConfirmed(e.target.checked); setReviewed(false); }} />Çekim hızını onaylıyorum</label>
        </div>
      </div>
      <div className="sp-line">
        İlk basan ayak
        {[0,1].map(k => <button key={k} aria-pressed={foot === k} onClick={() => {
          setFoot(k);
          setReviewed(false);
        }}>{sprintFoot(k)}</button>)}
      </div>
      <div className="sa-review" onKeyDown={e => {
        if (!['ArrowLeft','ArrowRight'].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        jump(requested.current + (e.key === 'ArrowRight' ? 1 : -1));
      }}>
        <div>
          <canvas ref={canvas} tabIndex={0} aria-label="Video karesi" data-frame={shown} />
          <div className="sp-line sa-nav">
            <button disabled={target === 0} onClick={() => jump(target - 1)} aria-label="Önceki kare">←</button>
            <span role="status">{ready ? 'Kare ' + (shown+1) + ' / ' + clip.count : 'Kare açılıyor…'}</span>
            <button disabled={target === clip.count - 1} onClick={() => jump(target + 1)} aria-label="Sonraki kare">→</button>
          </div>
          <input aria-label="Kare seç" type="range" min={0} max={clip.count-1} value={target}
            onChange={e => jump(Number(e.target.value))} />
          <small>Oklarla kare kare ilerle. Basış (TD) ayağın yere değdiği, kalkış (TO) yerden ayrıldığı ilk karedir.</small>
        </div>
        <div>
          <div className="sa-marks">
            <b>Adım</b><b>Basış · TD</b><b>Kalkış · TO</b>
            {[0,1,2,3].map(k => <React.Fragment key={k}>
              <span>{k + 1}{foot != null && <small>{sprintFoot((foot+k)%2)}</small>}</span>
              {event(k * 2)}{event(k * 2 + 1)}
            </React.Fragment>)}
            <span>5</span>{event(8)}
            {marks[8] == null ? <small>İsteğe bağlı</small> : <button onClick={() => assign(8, null)}>Temizle</button>}
          </div>
          <small>5. basış görünüyorsa işaretle. Kare numarasına dokunarak o ana dönebilirsin.</small>
        </div>
      </div>
      {run && <SprintIntervals run={run} />}
      {why && <p role="status">{why}</p>}
      <div className="sp-line">
        <label><input type="checkbox" checked={reviewed} disabled={!!why || !ready}
          onChange={e => setReviewed(e.target.checked)} />Kareleri kontrol ettim</label>
        <button className="sp-main" disabled={!reviewed || !!why || !ready} onClick={() => save(run)}>
          Denemeyi kaydet
        </button>
      </div>
    </>
  );
}
