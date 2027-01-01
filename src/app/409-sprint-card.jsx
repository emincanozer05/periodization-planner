const sprintCardFields = {
  t5: ['0–5 m', 's', 3],
  t10: ['0–10 m', 's', 3],
  contact: ['Temas süresi', 'ms', 1],
  hz: ['Adım frekansı', 'Hz', 2],
  ratio: ['Adım uzunluğu', '× bacak', 2],
  trunk: ['Gövde açısı · TD', '°', 1],
  shin: ['Kaval açısı · TD', '°', 1],
  landing: ['Basış mesafesi · TD', '× bacak', 2],
  extension: ['Kalça ekstansiyonu · TO', '°', 1],
  flight: ['Uçuş süresi', 'ms', 1],
  length: ['Adım uzunluğu', 'm', 2],
  trunkTO: ['Gövde açısı · TO', '°', 1],
  knee: ['Diz açısı · TD', '°', 1],
  kneeTO: ['Diz açısı · TO', '°', 1],
  spread: ['Uyluk açıklığı · TO', '°', 1],
};
function SprintThresholds({ ath, updAth, back }) {
  const [draft, setDraft] = useState(() => ({ df: 35, ...ath.sprintThresholds }));
  const [error, setError] = useState('');
  const field = (key, label, aria = label) => (
    <label>
      {label}
      <input
        inputMode="decimal"
        aria-label={aria}
        placeholder="—"
        value={draft[key] ?? ''}
        onChange={(e) => {
          setError('');
          setDraft({ ...draft, [key]: e.target.value });
        }}
      />
    </label>
  );
  function submit() {
    const next = {};
    for (const [k, v] of Object.entries(draft)) {
      if (String(v).trim() === '') continue;
      const n = SprintInsights.number(v);
      if (
        n == null ||
        (['asymPct', 'asymDeg', 'contactMax', 'ratioMin', 'hzMin', 'df'].includes(k) && n <= 0)
      )
        return setError('Geçerli bir sayı gir. Fark ve performans eşikleri pozitif olmalı.');
      next[k] = n;
    }
    for (const k of SprintInsights.targets) {
      const lo = next[k + 'Min'],
        hi = next[k + 'Max'];
      if ((lo == null) !== (hi == null) || lo > hi)
        return setError(
          sprintCardFields[k][0] + ' için iki sınırı küçükten büyüğe gir veya ikisini de boş bırak.',
        );
    }
    updAth(ath.id, () => ({ sprintThresholds: next }));
    back();
  }
  return (
    <section className="sprint-panel sp-accel">
      <h3>Sprint eşikleri · {ath.name}</h3>
      <p>Bu sporcu için hedef aralıkları belirle. Boş bıraktığın açılar ve basış mesafesi nötr görünür.</p>
      {SprintInsights.targets.map((k) => {
        const [name, unit] = sprintCardFields[k];
        return (
          <div className="sa-bound" key={k}>
            <b>
              {name} ({unit})
            </b>
            {field(k + 'Min', 'Alt', name + ' alt sınır')}
            {field(k + 'Max', 'Üst', name + ' üst sınır')}
          </div>
        );
      })}
      <h4>Öncelik kuralları</h4>
      <small>
        Temas, adım uzunluğu veya frekans sınırı boşsa aynı grupta en az sekiz sporcunun takım dilimi
        kullanılır. Dorsifleksiyon için varsayılan eşik 35°.
      </small>
      <div className="sp-grid">
        {field('contactMax', 'En uzun temas (ms)')}
        {field('ratioMin', 'En kısa adım / bacak')}
        {field('hzMin', 'En düşük frekans (Hz)')}
        {field('df', 'Dorsifleksiyon alt sınırı (°)')}
      </div>
      <small>
        Sağ-sol farkı aynı yönde üç denemenin en az ikisinde eşiğe ulaşırsa işaretlenir. Boşsa yalnız fark
        gösterilir.
      </small>
      <div className="sp-grid">
        {field('asymPct', 'Sağ-sol farkı (%)')}
        {field('asymDeg', 'Açı farkı (°)')}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="sp-line">
        <button className="sp-main" onClick={submit}>
          Eşikleri kaydet
        </button>
        <button onClick={back}>Vazgeç</button>
      </div>
    </section>
  );
}

function SprintReplay({ run, file }) {
  const canvas = useRef(null),
    worker = useRef(null),
    target = useRef(0);
  const [error, setError] = useState(''),
    [shown, setShown] = useState(null),
    [play, setPlay] = useState(false);
  const frames = useMemo(() => run.samples.filter((_, i) => i % SprintGeometry.width === 0), [run]);
  const jump = (index) => {
    target.current = index;
    worker.current?.postMessage({ frame: frames[index] });
  };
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
      w.onerror = () => fail('Video okuyucu açılamadı.');
      w.onmessage = ({ data }) => {
        if (data.error) return fail(data.error);
        if (data.key) {
          if (run.clip.length !== data.key.length || !data.key.every((n, i) => run.clip[i] === n))
            return fail('Bu video kayıtla eşleşmiyor. Aynı orijinal dosyayı seç.');
          jump(0);
        }
        const bitmap = data.bitmap;
        if (!bitmap) return;
        try {
          const c = canvas.current,
            i = target.current;
          if (!c || frames[i] !== data.frame) return;
          c.width = bitmap.width;
          c.height = bitmap.height;
          c.getContext('2d').drawImage(bitmap, 0, 0);
          sprintDrawPose(c, SprintGeometry.unpack(run.samples, i * SprintGeometry.width));
          setShown(i);
        } finally {
          bitmap.close();
        }
      };
      w.postMessage({ file, verify: true });
    } catch {
      fail('Video okuyucu açılamadı.');
    }
    return () => {
      w?.terminate();
      worker.current = null;
    };
  }, [file, run]);
  useEffect(() => {
    if (!play || shown == null || error) return;
    if (shown >= frames.length - 1) {
      if (target.current === shown) setPlay(false);
      return;
    }
    const timer = setTimeout(
      () => jump(shown + 1),
      Math.max(16, (1000 * (frames[shown + 1] - frames[shown])) / 30),
    );
    return () => clearTimeout(timer);
  }, [play, shown, error]);
  if (error) return <p role="alert">{error}</p>;
  const seek = (i) => {
    setPlay(false);
    jump(i);
  };
  return (
    <div className="sa-replay">
      {shown == null && <small role="status">Dosya doğrulanıyor…</small>}
      <canvas ref={canvas} aria-label="İskeletli tekrar" hidden={shown == null} data-frame={frames[shown]} />
      {shown != null && (
        <>
          <input
            type="range"
            aria-label="Tekrar karesi"
            value={shown}
            min="0"
            max={frames.length - 1}
            onChange={(e) => seek(Number(e.target.value))}
          />
          <div className="sp-line">
            <button
              onClick={() => {
                if (!play && shown === frames.length - 1) jump(0);
                setPlay(!play);
              }}
            >
              {play ? 'Duraklat' : 'Yavaş oynat'}
            </button>
            <small>Kare {frames[shown] + 1} · Sol sarı, sağ mavi</small>
          </div>
          <div className="sp-line">
            {run.marks.map(
              (m, i) =>
                m != null && (
                  <button key={i} aria-pressed={m === frames[shown]} onClick={() => seek(frames.indexOf(m))}>
                    {Math.floor(i / 2) + 1}. {i % 2 ? 'TO' : 'TD'}
                  </button>
                ),
            )}
          </div>
        </>
      )}
    </div>
  );
}

function SprintVideoChoice({ day, session }) {
  const [selected, setSelected] = useState(session);
  const entries = Object.entries(day.sprintAccel.trials).filter(
    ([, r]) => r.samples?.length && r.clip?.length,
  );
  if (!entries.length) return null;
  const run = selected && day.sprintAccel.trials[selected.trial];
  return (
    <details className="sa-attach" open={!!selected}>
      <summary>İskeletli tekrar</summary>
      <div className="sp-line">
        {entries
          .filter(([n]) => !selected || String(selected.trial) === n)
          .map(([n]) => (
            <label key={n} className="sa-select">
              {n}. deneme · {selected ? 'Dosyayı değiştir' : 'Videoyu seç'}
              <input
                type="file"
                aria-label={n + '. deneme videosunu yeniden seç'}
                accept="video/mp4,video/quicktime,.mp4,.mov,.m4v"
                onChange={(e) => {
                  const file = e.target.files[0];
                  if (file) setSelected({ trial: n, file, id: crypto.randomUUID() });
                  e.target.value = '';
                }}
              />
            </label>
          ))}
        {selected && (
          <>
            <button onClick={() => setSelected(null)}>Tekrarı kapat</button>
          </>
        )}
      </div>
      {run?.samples && <SprintReplay key={selected.id} file={selected.file} run={run} />}
    </details>
  );
}

// Print a copy of the rendered numeric report. Never copy the player,
// controls, file inputs or unrelated athlete profile into the print window.
function sprintPrintCard(el) {
  const w = window.open('', '_blank');
  if (!w) {
    window.alert('Yazdırmak için açılır pencerelere izin ver.');
    return;
  }
  const doc = w.document;
  doc.title = 'Atletron · 0–10 m sprint';
  doc.documentElement.lang = 'tr';
  const style = doc.createElement('style');
  style.textContent = `
    @page{size:A4;margin:14mm}
    body{font:12px/1.5 Arial,sans-serif;color:#1e1e1e;margin:0}
    .sa-identity{padding:12px 16px;background:#1e1e1e;color:white;border-bottom:3px solid #d5af6f}
    h3,h4,p{margin:6px 0}h3{font-size:18px}
    .sa-gates,.sa-focus{display:flex;gap:12px;margin:12px 0}
    .sa-gates>div,.sa-focus>div{flex:1;padding:10px;border:1px solid #ccc;border-radius:5px}
    strong{font-size:22px;display:block}small{display:block;font-size:11px}
    table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;margin:12px 0}
    th,td{border-bottom:1px solid #ddd;text-align:left;padding:7px 4px}
    .sa-green{color:#13643e}.sa-red{color:#a32424}.sa-yellow{color:#815100}
    *{print-color-adjust:exact}tr,.sa-focus{break-inside:avoid}
  `;
  doc.head.appendChild(style);
  doc.body.appendChild(el.cloneNode(true));
  w.focus();
  w.print();
}

function SprintAthleteCard({ ath, athletes, day, session, preview = false }) {
  const area = useRef(null);
  const result = useMemo(() => {
    const date = day.date;
    const wellness = wvDay(ath, date);
    const today = fmt(new Date());
    const pain = !!(
      wellness?.pain ||
      wellness?.note ||
      athPainReports(ath, date).length ||
      athPainNote(ath, date) ||
      (today !== date && (athPainReports(ath, today).length || athPainNote(ath, today)))
    );
    return SprintInsights.evaluate(ath, athletes || [], date, ath.sprintThresholds || {}, {
      pain,
      ready: wellness?.readiness ?? null,
    });
  }, [ath, athletes, day]);
  const { rows, screen, health } = result;
  const number = (k, v, signed = false) =>
    (signed && v > 0 ? '+' : '') + sprintNum(v, sprintCardFields[k][2]);
  const table = (keys, title) => (
    <table className="sa-metrics" aria-label={title}>
      <thead>
        <tr>
          {['Metrik', 'Bu test', 'Önceki', 'Değişim', 'Durum', 'Güven'].map((x) => (
            <th key={x}>{x}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {keys.map((k) => {
          const r = rows[k],
            [label, unit] = sprintCardFields[k];
          return (
            <tr key={k}>
              <th scope="row">
                {label} <small>{unit}</small>
              </th>
              <td data-name="Bu test">
                <b>{number(k, r.x)}</b>
              </td>
              <td data-name="Önceki">{number(k, r.y)}</td>
              <td data-name="Değişim">
                {number(k, r.delta, true)}
                {r.trend && r.trend !== r.state && <small>{r.trend}</small>}
              </td>
              <td className={'sa-' + r.color}>
                <b>
                  {r.color === 'grey' ? '—' : { green: '✓', yellow: '≈', red: '!' }[r.color] + ' ' + r.state}
                </b>
              </td>
              <td className={r.confidence === 'Düşük' ? 'sa-yellow' : ''}>{r.confidence}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
  const sideKeys = Object.keys(rows).filter((k) => rows[k].side);
  return (
    <article className="sa-card">
      <div ref={area}>
        <div className="sa-identity">
          <small>ATLETRON · 0–10 M İVMELENME {preview ? '· ÖNİZLEME' : ''}</small>
          <h3>{ath.name}</h3>
          <small>
            {day.date} · {result.count}/3 deneme{' '}
            {result.previous ? ' · Önceki ' + result.previous : ' · İlk test'}
          </small>
        </div>
        <div className="sa-gates">
          {SprintInsights.gates.map((k) => {
            const r = rows[k];
            return (
              <div key={k}>
                <b>{sprintCardFields[k][0]}</b>
                <strong>
                  {number(k, r.x)}
                  {r.x != null ? ' s' : ''}
                </strong>
                <small>
                  {r.delta != null
                    ? number(k, r.delta, true) + ' s · ' + (r.trend || 'Fark')
                    : r.x == null
                      ? 'Ölçülmedi'
                      : 'Önceki ölçüm yok'}
                </small>
                {r.priority && <small className="sa-red">! Takım önceliği</small>}
              </div>
            );
          })}
        </div>
        {table(SprintInsights.primary, 'Sprint özeti')}
        <small>Kalça ortası kütle merkezinin yaklaşık göstergesidir. TD basış, TO kalkış anıdır.</small>
        {Object.values(day.sprintAccel.trials).some((r) => r.fps < 120) && (
          <small className="sa-warning">
            120 fps altındaki videolardan yalnız düşük güvenli açılar alınır.
          </small>
        )}
        <h4>Bu hafta 2 öncelik</h4>
        {health.pain && <p className="sa-warning">Ağrı bildirimi var. Önce değerlendir.</p>}
        <div className="sa-focus">
          {result.checks.map((c, i) => (
            <div key={c.title}>
              <b>
                {i + 1}. {c.title}
                {c.metric ? ' · ' + sprintCardFields[c.metric][0] : ''}
              </b>
              <p>{c.why}</p>
              {!health.pain && <span>{c.work}</span>}
            </div>
          ))}
        </div>
        {!result.checks.length && <small>Mevcut ölçüm ve eşiklerle öncelik belirlenmedi.</small>}
      </div>
      <div className="sp-line">
        <button onClick={() => sprintPrintCard(area.current)}>PDF / Yazdır</button>
      </div>
      <details className="sa-detail">
        <summary>Detay</summary>
        {table(SprintInsights.extra, 'Ek ölçümler')}
        <p>
          Her deneme ölçülebilen adımların, test ise denemelerin ortalamasıdır. Her iki testte üç değer varsa
          fark, iki testin standart sapmalarından büyük olanını aşmalıdır. Süre ve frekansta farkın bir
          karelik çözünürlüğü de aşması gerekir.
        </p>
        <p>
          {result.category == null
            ? 'Yaş kategorisi yok. Takım kıyası kapalı.'
            : (result.category === 1 ? 'A takımı' : 'Altyapı') +
              ' · Her metrik için en az 8 sporcu gerekir. En zayıf üçte birlik dilim önceliklidir.'}
        </p>
        <div className="sp-scroll">
          <table aria-label="Karşılaştırma dayanakları">
            <thead>
              <tr>
                <th>Metrik</th>
                <th>Deneme</th>
                <th>Değişim eşiği</th>
                <th>Takım</th>
              </tr>
            </thead>
            <tbody>
              {Object.values(rows).map((r) => (
                <tr key={r.k}>
                  <th>{sprintCardFields[r.k][0]}</th>
                  <td>{r.n}/3</td>
                  <td>{number(r.k, r.noise)}</td>
                  <td>
                    {r.priority == null
                      ? '—'
                      : r.peers + ' kişi · ' + (r.priority ? 'Öncelik' : 'Dilim dışı')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {result.checks
          .filter((c) => c.alternative)
          .map((c) => (
            <p key={c.title}>
              {c.title} · Alternatif egzersiz olarak {c.alternative} seçilebilir.
            </p>
          ))}
        <h4>Hareket ve hazır oluş</h4>
        <p>
          OHS {screen.ohs ?? '—'}/3 · ASLR {screen.aslr ?? '—'}/3 · Dorsifleksiyon {sprintDegrees(screen.df)}{' '}
          · Hazır oluş {sprintNum(health.ready)}/5
        </p>
        <small>
          Test gününe kadar en son ölçüm ve çift taraflı testlerde düşük değer kullanılır. Dorsifleksiyon
          eşiği {sprintDegrees(result.dfLimit)}.
        </small>
        <h4>Sağ-sol farkı</h4>
        {!sideKeys.length ? (
          <small>Üç denemede de iki tarafın ölçümleri gerekir.</small>
        ) : (
          <div className="sp-scroll">
            <table>
              <thead>
                <tr>
                  <th>Metrik</th>
                  <th>Sağ</th>
                  <th>Sol</th>
                  <th>Sağ − sol</th>
                </tr>
              </thead>
              <tbody>
                {sideKeys.map((k) => {
                  const s = rows[k].side;
                  return (
                    <tr key={k}>
                      <th>{sprintCardFields[k][0]}</th>
                      <td>{number(k, s.right)}</td>
                      <td>{number(k, s.left)}</td>
                      <td>
                        {sprintNum(s.diff)}
                        {s.degree ? '°' : '%'}
                        {s.consistent ? ' · Tutarlı' : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <small>
              Açılarda derece farkı, diğer ölçümlerde farkın mutlak değeri büyük tarafa oranı gösterilir. Artı
              işaret sağ değerin daha büyük olduğunu belirtir.
            </small>
          </div>
        )}
      </details>
      {!preview && ath.videoConsent !== 'no' && <SprintVideoChoice day={day} session={session} />}
    </article>
  );
}
