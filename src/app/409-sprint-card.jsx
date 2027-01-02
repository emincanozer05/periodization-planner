const sprintCardFields = {
  contact: ['Temas süresi', 'ms', 1],
  hz: ['Adım frekansı', 'Hz', 2],
  ratio: ['Adım uzunluğu', '× bacak', 2],
  trunk: ['Gövde açısı, basışta', '°', 1],
  shin: ['Kaval açısı, basışta', '°', 1],
  landing: ['Basış mesafesi', '× bacak', 2],
  extension: ['Kalça açısı, kalkışta', '°', 1],
  flight: ['Uçuş süresi', 'ms', 1],
  length: ['Adım uzunluğu', 'm', 2],
  trunkTO: ['Gövde açısı, kalkışta', '°', 1],
  knee: ['Diz açısı, basışta', '°', 1],
  kneeTO: ['Diz açısı, kalkışta', '°', 1],
  spread: ['Uyluk açıklığı, kalkışta', '°', 1],
};
const sprintGate = (m) => '0–' + String(m).replace('.', ',') + ' m';
// Photocell rows are named after the distance the coach chose.
const sprintField = (k) => sprintCardFields[k] || [sprintGate(k.slice(1)), 's', 3];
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
      <SprintBack title="Eşikler" back={back} />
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
      <div className="sa-submit">
        <button className="sp-main" onClick={submit}>
          Eşikleri kaydet
        </button>
      </div>
    </section>
  );
}

function SprintReplay({ run, file, again }) {
  const canvas = useRef(null),
    worker = useRef(null),
    target = useRef(0);
  const [error, setError] = useState(''),
    [shown, setShown] = useState(null),
    [play, setPlay] = useState(false);
  const frames = useMemo(() => SprintGeometry.sampled(run.samples), [run]);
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
      w = new Worker('sprint-frames.js?v=5');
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
          sprintDrawPose(c, SprintGeometry.replayed(run, i));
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
  if (error)
    return (
      <p role="alert">
        {error} <button onClick={again}>Başka video seç</button>
      </p>
    );
  const seek = (i) => {
    setPlay(false);
    jump(i);
  };
  // The arrows go from one marked moment to the next, the slider covers the frames between.
  const moments = run.marks.filter((m) => m != null),
    at = frames[shown],
    moment = run.marks.indexOf(at),
    before = moments.filter((m) => m < at).at(-1),
    after = moments.find((m) => m > at);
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
          <div className="sa-nav">
            <button aria-label="Önceki an" disabled={before == null} onClick={() => seek(frames.indexOf(before))}>
              ←
            </button>
            <button
              className="sa-play"
              onClick={() => {
                if (!play && shown === frames.length - 1) jump(0);
                setPlay(!play);
              }}
            >
              {play ? 'Duraklat' : 'Yavaş oynat'}
            </button>
            <button aria-label="Sonraki an" disabled={after == null} onClick={() => seek(frames.indexOf(after))}>
              →
            </button>
          </div>
          <small role="status">
            {moment >= 0 ? sprintMoment(moment) + ' · ' : ''}Kare {frames[shown] + 1} · Sol sarı, sağ mavi
          </small>
        </>
      )}
    </div>
  );
}

function SprintVideoChoice({ day, session }) {
  const [selected, setSelected] = useState(session),
    [open, setOpen] = useState(!!session);
  const entries = Object.entries(day.sprintAccel.trials).filter(
    ([, r]) => r.samples?.length && r.clip?.length,
  );
  if (!entries.length) return null;
  const run = selected && day.sprintAccel.trials[selected.trial];
  return (
    <details
      className="sa-attach"
      open={open}
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
        // Closing releases the video.
        if (!e.currentTarget.open) setSelected(null);
      }}
    >
      <summary>İskeletli tekrar{selected ? ' · ' + selected.trial + '. deneme' : ''}</summary>
      {!run && (
        <>
          <small>Denemenin orijinal videosunu bu cihazdan seç.</small>
          <div className="sp-line">
            {entries.map(([n]) => (
              <label key={n} className="sa-select">
                {n}. deneme
                <input
                  type="file"
                  aria-label={n + '. deneme videosunu seç'}
                  accept="video/mp4,video/quicktime,.mp4,.mov,.m4v"
                  onChange={(e) => {
                    const file = e.target.files[0];
                    if (file) setSelected({ trial: n, file, id: crypto.randomUUID() });
                    e.target.value = '';
                  }}
                />
              </label>
            ))}
          </div>
        </>
      )}
      {run?.samples && (
        <SprintReplay key={selected.id} file={selected.file} run={run} again={() => setSelected(null)} />
      )}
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
  doc.title = 'Atletron · Sprint analizi';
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
    .sa-doubt{display:inline-block;width:7px;height:7px;border-radius:50%;background:#b97a00;margin-right:5px}
    *{print-color-adjust:exact}tr,.sa-focus{break-inside:avoid}
  `;
  doc.head.appendChild(style);
  doc.body.appendChild(el.cloneNode(true));
  w.focus();
  w.print();
}

function SprintAthleteCard({ ath, athletes, day, dates, pick, report, renew, session }) {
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
    (signed && v > 0 ? '+' : '') + sprintNum(v, sprintField(k)[2]);
  // Columns appear once there is something to put in them. A first test is a list of values.
  // What was not measured is named in one line instead of a row of dashes each.
  const table = (all, title) => {
    const keys = all.filter((k) => rows[k].x != null || rows[k].y != null),
      none = all.filter((k) => !keys.includes(k));
    const list = keys.map((k) => rows[k]),
      before = list.some((r) => r.y != null),
      state = list.some((r) => r.color !== 'grey' || r.trend);
    return (
      <>
      {keys.length > 0 && (
      <table className="sa-metrics" aria-label={title}>
        <thead>
          <tr>
            {['Ölçüm', 'Bu test', before && 'Önceki', before && 'Değişim', state && 'Durum']
              .filter(Boolean)
              .map((x) => (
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
                  {r.confidence === 'Düşük' && (
                    <i className="sa-doubt" role="img" aria-label="Düşük güven" title="Düşük güven" />
                  )}
                  <b>{number(k, r.x)}</b>
                </td>
                {before && <td data-name="Önceki">{number(k, r.y)}</td>}
                {before && <td data-name="Değişim">{number(k, r.delta, true)}</td>}
                {state && (
                  <td className={'sa-state sa-' + r.color}>
                    {r.color !== 'grey' && (
                      <b>{{ green: '✓', yellow: '≈', red: '!' }[r.color] + ' ' + r.state}</b>
                    )}
                    {r.trend && r.trend !== r.state && <small>{r.trend}</small>}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      )}
      {none.length > 0 && (
        <small>Ölçülmedi: {none.map((k) => sprintCardFields[k][0].replace(',', '')).join(', ')}</small>
      )}
      </>
    );
  };
  const { angles } = SprintInsights;
  const slow = Object.values(day.sprintAccel.trials).some((r) => r.fps < 120);
  const sideKeys = Object.keys(rows).filter((k) => rows[k].side);
  return (
    <article className="sa-card">
      <div className="sa-when">
        {dates.length > 1 ? (
          <select aria-label="Test tarihi" value={day.date} onChange={(e) => pick(e.target.value)}>
            {dates.map((d) => (
              <option key={d} value={d}>
                {spdDay(d)}
              </option>
            ))}
          </select>
        ) : (
          <b>{spdDay(day.date)}</b>
        )}
        <small>
          {result.count}/3 deneme · {result.previous ? 'Önceki test ' + spdDay(result.previous) : 'İlk test'}
        </small>
      </div>
      <div ref={report}>
        <div className="sa-identity">
          <small>ATLETRON · SPRINT ANALİZİ</small>
          <h3>{ath.name}</h3>
          <small>
            {spdDay(day.date)} · {result.count}/3 deneme
            {result.previous ? ' · Önceki ' + spdDay(result.previous) : ' · İlk test'}
          </small>
        </div>
        {result.gates.length > 0 && (
          <div className="sa-gates">
            {result.gates.map((k) => {
              const r = rows[k];
              return (
                <div key={k}>
                  <b>{sprintField(k)[0]}</b>
                  <strong>
                    {number(k, r.x)}
                    {r.x != null ? ' s' : ''}
                  </strong>
                  <small>
                    {r.delta != null
                      ? number(k, r.delta, true) + ' s · ' + (r.trend || 'Fark')
                      : r.x == null
                        ? 'Süre girilmedi'
                        : result.previous
                          ? 'Önceki testte yok'
                          : 'Önceki ölçüm yok'}
                  </small>
                  {r.priority && <small className="sa-red">! Takım önceliği</small>}
                </div>
              );
            })}
          </div>
        )}
        {result.methods && (
          <p className="sa-warning">
            Ölçüm yöntemi farklı: bu testin kareleri {result.methods[0]}, öncekinin {result.methods[1]} işaretlendi.
            Küçük değişimler yöntemden gelebilir.
          </p>
        )}
        {result.versions && (
          <p className="sa-warning">
            Hesap sürümü farklı: bu test sürüm {result.versions[0].join(' ve ')}
            {result.versions[1].length > 0 && ', önceki sürüm ' + result.versions[1].join(' ve ')} ile ölçüldü.
            Küçük değişimler sürümden gelebilir.
          </p>
        )}
        {table(SprintInsights.primary.filter((k) => !angles.includes(k)), 'Sprint özeti')}
        <h4>Vücut açıları</h4>
        {angles.some((k) => rows[k].x != null || rows[k].y != null) ? (
          table(angles, 'Vücut açıları')
        ) : (
          <small>
            Bu testte açı ölçülmedi. Yeni denemede Otomatik’i seç ya da Elle’de Açıları da hesapla düğmesine bas.
          </small>
        )}
        {[...SprintInsights.primary, ...angles].some((k) => rows[k].confidence === 'Düşük') && (
          <small>
            <i className="sa-doubt" aria-hidden="true" />
            Düşük güven. {slow ? '120 fps altındaki videodan yalnız açılar alınır.' : 'Denemenin karelerini kontrol et.'}
          </small>
        )}
        {(result.checks.length > 0 || health.pain) && <h4>Bu haftanın öncelikleri</h4>}
        {health.pain && <p className="sa-warning">Ağrı bildirimi var. Önce değerlendir.</p>}
        {result.checks.length > 0 && (
          <div className="sa-focus">
            {result.checks.map((c, i) => (
              <div key={c.title}>
                <b>
                  {i + 1}. {c.title}
                  {c.metric ? ' · ' + sprintCardFields[c.metric][0] : ''}
                </b>
                <p>{c.why}</p>
                {!health.pain && <span>{c.work}</span>}
                {!health.pain && c.alternative && <small>Alternatif · {c.alternative}</small>}
              </div>
            ))}
          </div>
        )}
        {!result.checks.length && <small>Mevcut ölçüm ve eşiklerle öncelik belirlenmedi.</small>}
      </div>
      <details className="sa-detail">
        <summary>Ayrıntılar</summary>
        <h4>Denemeler</h4>
        <SprintTrials day={day} renew={renew} />
        <h4>Ek ölçümler</h4>
        {table(SprintInsights.extra.filter((k) => !angles.includes(k)), 'Ek ölçümler')}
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
        <h4>Hareket ve hazır oluş</h4>
        <p>
          OHS {screen.ohs ?? '—'}/3 · ASLR {screen.aslr ?? '—'}/3 · Dorsifleksiyon {sprintDegrees(screen.df)}{' '}
          · Hazır oluş {sprintNum(health.ready)}/5
        </p>
        <small>
          Test gününe kadar en son ölçüm ve çift taraflı testlerde düşük değer kullanılır. Dorsifleksiyon
          eşiği {sprintDegrees(result.dfLimit)}.
        </small>
        <details>
          <summary>Nasıl hesaplandı?</summary>
          <p>Kalça ortası kütle merkezinin yaklaşık göstergesidir. Basış ayağın yere değdiği, kalkış ayrıldığı andır.</p>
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
            {result.otherVersions && ' Takımda başka hesap sürümüyle ölçülen testler var.'}
          </p>
          <div className="sp-scroll">
            <table aria-label="Karşılaştırma dayanakları">
              <thead>
                <tr>
                  <th>Metrik</th>
                  <th>Deneme</th>
                  <th>Değişim eşiği</th>
                  <th>Takım</th>
                  <th>Güven</th>
                </tr>
              </thead>
              <tbody>
                {Object.values(rows).map((r) => (
                  <tr key={r.k}>
                    <th>{sprintField(r.k)[0]}</th>
                    <td>{r.n}/3</td>
                    <td>{number(r.k, r.noise)}</td>
                    <td>
                      {r.priority == null
                        ? '—'
                        : r.peers + ' kişi · ' + (r.priority ? 'Öncelik' : 'Dilim dışı')}
                    </td>
                    <td>{r.confidence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </details>
      {ath.videoConsent !== 'no' && <SprintVideoChoice day={day} session={session} />}
    </article>
  );
}
