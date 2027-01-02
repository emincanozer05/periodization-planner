// One menu for everything that is not needed on every visit. Native details, closes on choice, outside tap and Escape.
function SprintMenu({ items }) {
  const box = useRef(null);
  useEffect(() => {
    const away = (e) => {
      const el = box.current;
      if (!el?.open) return;
      if (e.type === 'keydown') {
        if (e.key !== 'Escape') return;
        el.firstElementChild.focus();
      } else if (el.contains(e.target)) return;
      el.open = false;
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', away);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', away);
    };
  }, []);
  return (
    <details className="sa-menu" ref={box}>
      <summary aria-label="Diğer araçlar" title="Diğer araçlar">
        ⋯
      </summary>
      <div>
        {items.filter(Boolean).map(([label, run]) => (
          <button
            key={label}
            onClick={() => {
              box.current.open = false;
              run();
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </details>
  );
}

// The legacy panel owns the archive and optional text generation. Mount it
// only when the coach explicitly opens the other sprint tools.
function SprintWorkspace(props) {
  const { ath, updAth } = props;
  // '' is the list of analyses. The others replace it: video (a new or an opened analysis), card (first
  // four steps of a day), trial, blind, limits, validation, legacy.
  const [view, setView] = useState('');
  const { stats, marked } = useMemo(() => {
    const roster = [ath, ...(props.athletes || []).filter((a) => a.id !== ath.id)];
    const trials = (list) =>
      list.flatMap((a) =>
        (a.tests || []).flatMap((t) =>
          Object.entries(t.sprintAccel?.trials || {}).map(([n, trial]) => ({
            ...trial,
            id: sprintTrialStore(a.id, t.date, n),
            label: (a.name || 'Sporcu') + ' · ' + t.date + ' · ' + n + '. deneme',
          })),
        ),
      );
    return {
      stats: SprintDetection.validation(trials(roster)),
      marked: SprintNumbers.videos(trials(roster.filter((a) => a.videoConsent !== 'no'))),
    };
  }, [ath, props.athletes]);
  const [saved, setSaved] = useState('');
  const [selected, setSelected] = useState('');
  const [session, setSession] = useState(null);
  const report = useRef(null);
  const denied = ath.videoConsent === 'no';
  const days = (ath.tests || [])
    .filter((t) => t.sprintAccel?.v === 1)
    .sort((a, b) => b.date.localeCompare(a.date));
  const active = days.find((t) => t.date === selected) || days[0];
  const items = useMemo(() => SprintAnalysis.list(ath.tests), [ath.tests]);
  const [item, setItem] = useState(null);
  const owner = { uid: FB()?.auth()?.currentUser?.uid || '' };
  // Thresholds and validation can be opened from the list and from the card, and go back there.
  const [from, setFrom] = useState('');
  const home = () => setView('');
  const visit = (next) => {
    setFrom(view);
    setView(next);
  };
  const open = (x) => {
    setSaved('');
    if (x.trial) {
      setSelected(x.date);
      return setView('card');
    }
    setItem(x);
    setView('video');
  };
  const remove = (x) => {
    if (!confirm(x.name + ' (' + spdDay(x.date) + ') silinsin mi? Bu işlem geri alınamaz.')) return;
    const blank = sprintVideoBlank(x.date);
    updAth(ath.id, (a) => ({
      tests: x.trial ? SprintAnalysis.removeTrial(a.tests, x.date, x.trial, blank) : SprintAnalysis.remove(a.tests, x.id, blank),
    }));
    SprintDrafts.remove(x.trial ? sprintTrialStore(ath.id, x.date, x.trial) : sprintVideoStore(x.id)).catch(() => {});
    setSaved('Analiz silindi.');
  };
  // A saved trial with the calculation of today. The result it had stays with it.
  const renew = async (date, trial, run) => {
    const { clips } = await SprintDrafts.load(sprintTrialStore(ath.id, date, trial)).catch(() => ({ clips: {} }));
    const next = SprintRun.renew(run, clips['video.raw']);
    updAth(ath.id, (a) => ({ tests: SprintTiming.save(a.tests, sprintVideoBlank(date), Number(trial), next) }));
  };
  const begin = (kind) => {
    setSession(null);
    setSaved('');
    setView(kind);
  };
  if (view === 'limits') return <SprintThresholds ath={ath} updAth={updAth} back={() => setView(from)} />;
  if (view === 'validation')
    return <SprintValidation stats={stats} marked={marked} back={() => setView(from)} add={denied ? null : () => begin('blind')} />;
  if (view === 'legacy') return <SprintPanel {...props} back={home} />;
  const consent = denied ? (
    <p role="alert">Bu sporcu için video analizi izni verilmemiş.</p>
  ) : (
    ath.videoConsent !== 'yes' && <p>Çekimden önce video analiz iznini al ve sporcu profiline işle.</p>
  );
  if (view === 'video')
    return <SprintVideoFlow key={item?.id || 'new'} ath={ath} item={item} names={items.map((x) => x.name)} owner={owner} updAth={updAth} close={home} />;
  if (view === '')
    return (
      <section className="sprint-panel sp-accel sv">
        <div className="sa-title">
          <div>
            <h3>Sprint analizi</h3>
          </div>
          <div className="sa-actions">
            {!denied && (
              <button className="sp-main" onClick={() => { setItem(null); setSaved(''); setView('video'); }}>
                Yeni analiz
              </button>
            )}
            <SprintMenu
              items={[
                ['İlk dört adım kartı', () => { setSaved(''); setView('card'); }],
                ['Fotosel, takım ve video arşivi', () => setView('legacy')],
                ['Eşikler', () => visit('limits')],
                ['Model doğrulaması', () => visit('validation')],
              ]}
            />
          </div>
        </div>
        {consent}
        {saved && <p role="status">{saved}</p>}
        {items.length ? (
          <SprintVideoList items={items} open={open} remove={remove} />
        ) : (
          <div className="sa-empty">
            <b>Henüz analiz yok</b>
            {!denied && <p>Yeni analiz ile yandan çekilmiş bir sprint videosu yükle.</p>}
          </div>
        )}
      </section>
    );
  const editing = !denied && (view === 'trial' || view === 'blind');
  return (
    <section className="sprint-panel sp-accel">
      <div className="sa-title">
        {!editing && (
          <button className="sa-back" aria-label="Sprint analizine dön" title="Geri" onClick={home}>
            ←
          </button>
        )}
        <div>
          <h3>İlk dört adım</h3>
          {view === 'blind' && <small>Bağımsız doğrulama</small>}
        </div>
        {!editing && (
          <div className="sa-actions">
            {!denied && (
              <button className="sp-main" onClick={() => begin('trial')}>
                Yeni deneme
              </button>
            )}
            <SprintMenu
              items={[
                active && ['PDF / Yazdır', () => sprintPrintCard(report.current)],
                ['Eşikler', () => visit('limits')],
                ['Model doğrulaması', () => visit('validation')],
              ]}
            />
          </div>
        )}
      </div>
      {consent}
      {editing ? (
        <SprintTrial
          ath={ath}
          days={days}
          updAth={updAth}
          validated={stats.passed}
          blind={view === 'blind'}
          owner={owner}
          tell={setSaved}
          close={(note, shown) => {
            if (shown) {
              setSession(shown);
              setSelected(shown.date);
            }
            setView('card');
            setSaved(note);
          }}
        />
      ) : (
        <>
          {saved && <p role="status">{saved}</p>}
          {!active && !denied && (
            <div className="sa-empty">
              <b>Henüz deneme yok</b>
              <p>Yandan çekilmiş bir video seç. İlk dört adımın temas süresi, frekansı ve açıları çıkar.</p>
            </div>
          )}
          {active && (
            <SprintAthleteCard
              key={active.date}
              ath={ath}
              athletes={props.athletes}
              day={active}
              dates={days.map((t) => t.date)}
              pick={(date) => {
                setSaved('');
                setSelected(date);
              }}
              report={report}
              renew={denied ? null : renew}
              session={session?.date === active.date ? session : null}
            />
          )}
        </>
      )}
    </section>
  );
}

// Every saved trial of the day, one closed row each.
function SprintTrials({ day, renew }) {
  return Object.entries(day.sprintAccel.trials).map(([number, r]) => (
    <details key={number}>
      <summary>
        {number}. deneme{' '}
        <b>
          {SprintInsights.times(r)
            .map((g) => sprintGate(g.m) + (g.s == null ? '' : ' ' + sprintNum(g.s, 2) + ' s'))
            .join(' · ')}
        </b>
      </summary>
      <small>
        {r.fps} fps · Bacak {sprintNum(r.legCm)} cm · İlk basış {sprintFoot(r.foot).toLowerCase()}
        {SprintInsights.version(r) != null && ' · Hesap sürümü ' + SprintInsights.version(r)}
      </small>
      {renew && <SprintRenew version={SprintInsights.version(r)} run={() => renew(day.date, number, r)} />}
      <SprintIntervals run={r} />
      <SprintAngles run={r} />
      <SprintPredictions run={r} />
      {(r.before || []).map((old, n) => (
        <details key={n}>
          <summary>Sürüm {SprintInsights.version(old)} sonucu</summary>
          <SprintIntervals run={old} />
          <SprintAngles run={old} />
          <SprintPredictions run={old} />
        </details>
      ))}
    </details>
  ));
}

// Shown only for a result of an earlier version. `run` may fail, its reason is shown then.
function SprintRenew({ version, run, label = 'Yeniden hesapla', note = 'Eski sonuç saklanır.', disabled }) {
  const [problem, setProblem] = useState('');
  if (version == null || version >= SprintDetection.version) return null;
  return (
    <>
      <div className="sa-odd">
        <span>
          Hesap sürümü {version} ile ölçüldü, güncel sürüm {SprintDetection.version}. {note}
        </span>
        {run && (
          <button
            disabled={disabled}
            onClick={async () => {
              setProblem('');
              try {
                await run();
              } catch (e) {
                setProblem(e.message + ' Kayıtlı sonuç değişmedi.');
              }
            }}
          >
            {label}
          </button>
        )}
      </div>
      {problem && <p role="alert">{problem}</p>}
    </>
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

function SprintTrial({ ath, days, updAth, validated, blind, owner, tell, close }) {
  const today = fmt(new Date());
  const runs = (date) => days.find((d) => d.date === date)?.sprintAccel.trials || {};
  const free = (date) => [1, 2, 3].find((n) => !runs(date)[n]) || 1;
  const [date, setDate] = useState(today);
  const [trial, setTrial] = useState(() => free(today));
  const [leg, setLeg] = useState(() => String(runs(today)[1]?.legCm ?? ''));
  // Distances are the coach's choice and may stay empty. The trials of one day usually share them.
  const [gates, setGates] = useState(() => {
    const last = Object.values(runs(today)).at(-1);
    return last ? SprintInsights.times(last).map((g) => ({ m: g.m, s: '' })) : [];
  });
  const [other, setOther] = useState(null);
  const [otherError, setOtherError] = useState('');
  const measure = (m) => setGates([...gates, { m, s: '' }].sort((a, b) => a.m - b.m));
  const addOther = () => {
    const m = number(other);
    setOtherError('');
    if (other.trim() && !(m > 0 && m <= 400)) return setOtherError('Mesafeyi metre olarak yaz.');
    if (m > 0 && !gates.some((g) => g.m === m)) measure(m);
    setOther(null);
  };
  const [file, setFile] = useState(null);
  const [review, setReview] = useState(false);
  const [editInfo, setEditInfo] = useState(false);
  const exists = runs(date)[trial];
  const cancel = () => {
    if (!file || confirm('Kaydedilmemiş kare işaretleri silinsin mi?')) close('');
  };
  // `raw` is what the model saw, without an analysis there is none.
  const save = (run, raw) => {
    if (exists && !confirm(spdDay(date) + ' tarihli ' + trial + '. denemenin ölçümleri değiştirilsin mi?')) return;
    const blank = { ...makeTest(), date, year: parseD(date).getFullYear(), battery: [] };
    updAth(ath.id, (a) => ({ tests: SprintTiming.save(a.tests, blank, trial, run) }));
    const done = spdDay(date) + ' · ' + trial + '. deneme kaydedildi.',
      id = sprintTrialStore(ath.id, date, trial);
    close(done, { date, trial, file: file.data, id: file.id });
    // The one of a trial that was replaced goes first, it belongs to another video.
    SprintDrafts.remove(id)
      .then(() => raw && SprintDrafts.save({ id, uid: owner.uid, scope: 'trial', updated: Date.now() }, { views: {} }, { 'video.raw': raw }))
      .catch(() => raw && tell(done + ' Ham veri bu cihazda saklanamadı, bu deneme sonradan yeniden hesaplanamaz.'));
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
          {date ? spdDay(date) : 'Tarih seç'} · {trial}. deneme <span>{editInfo ? 'Kapat' : 'Düzenle'}</span>
        </button>
        <button className="sa-quiet" onClick={cancel}>
          İptal
        </button>
      </div>
      {editInfo && (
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
            <div className="sa-dist" role="group" aria-label="Mesafe, isteğe bağlı">
              Mesafe (m) · isteğe bağlı
              <div>
                {[...new Set([...sprintDistances, ...gates.map((g) => g.m)])]
                  .sort((a, b) => a - b)
                  .map((m) => {
                    const on = gates.some((g) => g.m === m);
                    return (
                      <button
                        key={m}
                        aria-label={sprintGate(m)}
                        aria-pressed={on}
                        onClick={() => (on ? setGates(gates.filter((g) => g.m !== m)) : measure(m))}
                      >
                        {String(m).replace('.', ',')}
                      </button>
                    );
                  })}
                {other === null ? (
                  <button onClick={() => setOther('')}>Başka</button>
                ) : (
                  <input
                    autoFocus
                    inputMode="decimal"
                    aria-label="Başka mesafe (m)"
                    placeholder="m"
                    value={other}
                    onChange={(e) => setOther(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
                    onBlur={addOther}
                  />
                )}
              </div>
              {otherError && <small role="alert">{otherError}</small>}
            </div>
            {gates.map((g) => (
              <React.Fragment key={g.m}>
                {numeric(
                  sprintGate(g.m) + ' (s)',
                  g.s,
                  (s) => setGates(gates.map((x) => (x.m === g.m ? { ...x, s } : x))),
                  'Varsa',
                )}
              </React.Fragment>
            ))}
          </div>
          <SprintFrameEditor
            key={file.id}
            file={file.data}
            date={date}
            save={save}
            validated={validated}
            blind={blind}
            onReview={setReview}
            retry={() => {
              setReview(false);
              setFile({ ...file, id: crypto.randomUUID() });
            }}
            legCm={number(leg)}
            gates={gates.map((g) => ({ m: g.m, s: g.s.trim() ? number(g.s) : null }))}
          />
        </>
      )}
      {!review && (
          <details className="sa-help">
            <summary>Çekim rehberi</summary>
            <p>
              Telefonu yatay tut, tripoda kalça yüksekliğinde sabitle. Yaklaşık 2,5 m hizasından koşu hattına
              dik ve tam yandan çek. Çıkış ve ilk beş basış, yani yaklaşık ilk 6 m kadrajı doldursun ve tüm
              vücut görünsün.
            </p>
            <p>
              Adım uzunluğu ve basış mesafesi de istiyorsan koşu çizgisine üç düz bant yapıştır, örneğin 0, 3
              ve 6 m’ye. Bant yoksa süre, frekans ve açılar yine ölçülür. İyi ışıkta tercihen 240 fps, en az 120 fps kullan. Telefondaki orijinali seç.
              Mesajlaşma uygulamaları kare hızını düşürebilir.
            </p>
            <p>
              Ayakta iki nokta çıkışı yap, fotosel kullanıyorsan ilk kapının 0,5 m gerisinden. Üç deneme arasında 2–3 dakika tam
              dinlen.
            </p>
          </details>
      )}
    </>
  );
}

function SprintFrameEditor({ file, date, save, onReview, retry, legCm, gates, validated, blind }) {
  const worker = useRef(null),
    canvas = useRef(null),
    requested = useRef(0);
  const [clip, setClip] = useState(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  // Empty means the rate of the file. Only a slow-motion file without it needs the coach.
  const [fps, setFps] = useState('');
  const [editRate, setEditRate] = useState(false);
  // Rate at which the steps of a file that looks like slow motion make sense.
  const [slow, setSlow] = useState(null);
  const [manual, setManual] = useState(false);
  // Manual marks can get angles too: the model then only finds the body, the marks stay.
  const [adding, setAdding] = useState(false);
  const [slot, setSlot] = useState(0);
  // Tapes on the ground are optional, they only add step length and landing distance.
  const [taping, setTaping] = useState(false);
  const [tape, setTape] = useState(['3', '6']);
  const at = tape.map(SprintRules.num);
  const [foot, setFoot] = useState(null);
  const [target, setTarget] = useState(0);
  const [shown, setShown] = useState(null);
  const [marks, setMarks] = useState(() => Array(9).fill(null));
  // Uncertain frames must have been on screen once before the trial can be saved.
  const [seen, setSeen] = useState([0]);
  const analysis = useRef(null),
    bodies = useRef(null),
    poses = useRef(null);
  const [auto, setAuto] = useState(null);
  const [reference, setReference] = useState(null);
  const [busy, setBusy] = useState(null);
  const [failure, setFailure] = useState('');
  const [overlay, setOverlay] = useState(true);
  const overlayOn = useRef(true);
  const [line, setLine] = useState([]);
  const [flips, setFlips] = useState([]);
  const markers = useRef([]),
    spots = useRef(tape),
    changes = useRef([]),
    source = useRef(null);
  const [pickError, setPickError] = useState('');
  // Joints the coach moved: {i, k, x, y}, the last one of a joint counts. The model's own are never changed.
  const [fixes, setFixes] = useState([]);
  const [fixing, setFixing] = useState(false);
  const [held, setHeld] = useState(null),
    [placing, setPlacing] = useState(null);
  const moved = useRef([]),
    lens = useRef(null),
    hold = useRef(null),
    picture = useRef(null);
  useEffect(() => () => analysis.current?.terminate(), []);

  // Draws the frame on screen from refs only, the worker and a drag both call it.
  const paint = () => {
    const c = canvas.current;
    if (!c || !picture.current) return;
    const { bitmap, frame } = picture.current,
      view = lens.current,
      z = view ? view.z : 1;
    const w = Math.round((view ? view.w : bitmap.width) * z),
      h = Math.round((view ? view.h : bitmap.height) * z);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    c.style.setProperty('--video-ratio', String(w / h));
    const ctx = c.getContext('2d');
    const pose =
      poses.current && SprintGeometry.corrected(poses.current[frame], frame, changes.current, moved.current);
    if (view) {
      ctx.setTransform(z, 0, 0, z, -view.x * z, -view.y * z);
      ctx.drawImage(bitmap, 0, 0);
      sprintDrawPose(c, { ...pose, multi: false, swap: false }, z);
      // 11 px on screen, whatever the size of the video.
      const size = (11 * c.width) / (c.getBoundingClientRect().width || c.width) / z;
      sprintDrawHandles(ctx, pose, view.joints, view.held, size);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      return;
    }
    ctx.drawImage(bitmap, 0, 0);
    if (overlayOn.current && pose) sprintDrawPose(c, pose);
    if (frame === 0 && markers.current.length) {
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
        ctx.fillText(['0', ...spots.current][i / 2] + ' m', x, y - r * 1.45);
      }
    }
  };
  useLayoutEffect(() => {
    spots.current = tape;
    paint();
  }, [tape]);
  useLayoutEffect(() => {
    moved.current = fixes;
    if (lens.current) lens.current.held = held;
    paint();
  }, [fixes, fixing, held]);
  useLayoutEffect(() => {
    if (fixing) canvas.current.scrollIntoView({ block: 'nearest' });
  }, [fixing]);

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
      w.onerror = () =>
        fail('Video okuyucu başlatılamadı. Sayfayı yenile ve güncel bir tarayıcıda tekrar dene.');
      w.onmessage = ({ data }) => {
        if (data.error) return fail(data.error);
        if (data.progress != null) return setProgress(data.progress);
        if (data.pts) {
          try {
            setClip(SprintTiming.timeline(data.pts, data.timescale, data.camera));
          } catch (e) {
            fail(e.message);
          }
          return;
        }
        if (data.frame !== requested.current || !canvas.current) return data.bitmap.close();
        picture.current?.bitmap.close();
        picture.current = data;
        paint();
        setShown(data.frame);
      };
      w.postMessage({ file });
    } catch {
      fail('Video okuyucu başlatılamadı. Siteyi güncel bir tarayıcıda HTTPS üzerinden aç.');
    }
    return () => {
      w?.terminate();
      worker.current = null;
      picture.current?.bitmap.close();
      picture.current = null;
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
    setSeen([...new Set([...seen, slot])]);
  };
  const open = (n) => {
    setSlot(n);
    setSeen([...new Set([...seen, n])]);
    if (marks[n] != null) jump(marks[n]);
  };
  const markLine = (next) => {
    try {
      if (next.length === 6) {
        const c = SprintGeometry.calibration(next, at);
        if (source.current && c.dir !== source.current.dir)
          throw Error('Bant sırası koşu yönüyle uyuşmuyor.');
      }
      setPickError('');
      setLine(next);
      markers.current = next;
      jump(0);
    } catch (e) {
      setPickError(e.message);
    }
  };
  // Canvas pixel under the pointer and the size of one on screen. The picture is centred in its box.
  const locate = (e) => {
    const c = canvas.current,
      r = c.getBoundingClientRect(),
      k = Math.min(r.width / c.width, r.height / c.height);
    return [
      (e.clientX - r.left - r.width / 2) / k + c.width / 2,
      (e.clientY - r.top - r.height / 2) / k + c.height / 2,
      k,
    ];
  };
  const pick = (e) => {
    if (!ready || shown !== 0 || line.length === 6) return;
    const c = canvas.current,
      [x, y] = locate(e);
    if (x >= 0 && x < c.width && y >= 0 && y < c.height) markLine([...line, x, y]);
  };
  const setSides = (next) => {
    changes.current = next;
    setFlips(next);
    jump(shown);
  };
  const eventLabel = (n) => Math.floor(n / 2) + 1 + (n % 2 ? '. kalkış' : '. basış');
  const suspect = (n) => {
    const frame = poses.current?.[marks[n]];
    return (auto?.scores[n] != null && auto.scores[n] < SprintDetection.low) || frame?.swap || frame?.overlap;
  };
  const event = (n) => {
    const m = marks[n];
    return (
      <button
        type="button"
        key={n}
        className={suspect(n) ? 'sa-low' : ''}
        aria-label={eventLabel(n) + (m == null ? ' · işaretlenmedi' : ' · kare ' + (m + 1))}
        title={suspect(n) ? 'Düşük güven, kareyi kontrol et' : undefined}
        aria-pressed={slot === n}
        disabled={!ready}
        onClick={() => open(n)}
      >
        {m == null ? '—' : m + 1}
      </button>
    );
  };
  const capture = String(fps).trim() ? SprintRules.num(fps) : clip.rate;
  const fast = capture >= 120;
  let run, why;
  // The angles of one moment are there before all nine frames are marked.
  const shape = (own) => {
    if (!poses.current || foot === null) return null;
    try {
      return SprintGeometry.measure(
        { marks, foot, legCm, fps: capture },
        poses.current,
        source.current.dir,
        fast ? line : [],
        flips,
        own,
        at,
      );
    } catch (e) {
      why = e.message;
      return null;
    }
  };
  const form = shape(fixes);
  try {
    run = SprintTiming.measure(clip, { fps: capture, confirmed: capture > 0, foot, legCm, gates, marks });
    if (form) run.geometry = form;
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
  // The steps in the bodies the model found, looked for at one capture rate.
  const detect = (rate) => SprintRun.detect(bodies.current.frames, bodies.current.w, bodies.current.h, clip, rate);
  const conclude = (rate) => {
    const { frames, w, h, key } = bodies.current;
    const size = SprintDetection.quality(frames, w, h, rate);
    const dir = SprintGeometry.direction(frames, w);
    if (!dir) throw Error('Koşu yönü belirlenemedi. Yandan, sabit kamera ile çek.');
    if (rate >= 120 && line.length && SprintGeometry.calibration(line, at)?.dir !== dir)
      throw Error('Bant sırası koşu yönüyle uyuşmuyor. Kalibrasyonu sıfırla ve 0 m bandından başla.');
    const result = rate >= SprintDetection.least && !manual ? detect(rate) : null;
    // A 30 fps file is too slow to look for steps in, unless it is slow motion: then they fit a faster rate.
    setSlow(
      (!result && !manual && SprintTiming.rates(clip).find(
        (r) => r >= 120 && SprintTiming.human(SprintTiming.cadence(clip, detect(r).marks, r)),
      )) || null,
    );
    poses.current = SprintDetection.smooth(frames, size, rate);
    source.current = { dir, key, initial: line, at };
    setAuto(result);
    setAdding(false);
    setTaping(false);
    setSlot(0);
    setSeen([0]);
    onReview(true);
    if (blind) setReference({ clip: key, foot, marks: marks.slice() });
    else if (result) {
      setFoot(result.foot);
      setMarks(result.marks.slice());
    }
    jump((blind || !result ? marks[0] : result.marks[0]) ?? 0);
  };
  const start = () => {
    if (analysis.current || !ready) return;
    setFailure('');
    if (!(capture > 0) || capture < clip.fileFps * 0.99)
      return setFailure('Çekim hızı dosya hızından düşük. Gerçek çekim hızını kontrol et.');
    if (
      capture >= SprintDetection.least &&
      !blind &&
      !manual &&
      marks.some((m) => m != null) &&
      !confirm('İşaretler otomatik önerilerle değiştirilsin mi?')
    )
      return;
    const fail = (message) => {
      stop();
      setFailure(message);
    };
    try {
      const w = new Worker('sprint-frames.js?v=5');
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
          bodies.current = { frames, w: data.w, h: data.h, key: data.key, raw: sprintRaw(data, clip) };
          conclude(capture);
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
      form?.fixes ||
      line !== source.current.initial ||
      (line.length > 0 && at.join() !== source.current.at.join()) ||
      foot !== auto.foot ||
      marks.some((m, i) => m !== auto.marks[i]));
  const confident =
    auto &&
    auto.scores.every((s) => s >= SprintDetection.low) &&
    run?.geometry?.scores.every((s) => s >= SprintDetection.low);
  const requireReview = !validated || capture !== 240 || !confident || adjusted || blind;
  const odd = blind ? null : SprintTiming.rate(clip, marks, capture) || (slow && !marks.some((m) => m != null) ? { fps: slow } : null);
  const useRate = (rate) => {
    setFps(String(rate));
    setFailure('');
    setSlow(null);
    // Frames the coach already corrected stay, only the times follow the new rate.
    if (!bodies.current || manual || adjusted || (!auto && marks.some((m) => m != null))) return;
    try {
      conclude(rate);
    } catch (e) {
      setFailure(e.message);
    }
  };
  const saveResult = () => {
    const final = poses.current
      ? {
          ...run,
          algo: SprintDetection.version,
          clip: source.current.key,
          samples: SprintGeometry.pack(run, poses.current),
        }
      : run;
    if (!auto) return save(final, bodies.current?.raw);
    const { dir, initial, at: spots } = source.current;
    save(
      { ...final, auto: SprintRun.original(clip, run, auto, poses.current, dir, initial, spots), ...(reference && { reference }) },
      bodies.current.raw,
    );
  };
  const analyzed = !!poses.current;
  const marking = analyzed || (manual && !adding) || (blind && capture === 240);
  const referenceStep = blind && !reference;
  const canAnalyze = !analyzed && (!manual || adding || referenceStep);
  let fault = '';
  try {
    SprintTiming.gates(gates);
    if (fast && line.length === 6) SprintGeometry.calibration(line, at);
  } catch (e) {
    fault = e.message;
  }
  const prompt = !date
    ? 'Tarih seç.'
    : !(legCm > 0)
      ? 'Bacak boyunu gir.'
      : fault
        ? fault
        : !(capture > 0)
          ? 'Çekim hızını kontrol et ya da boş bırak.'
          : blind && capture !== 240
            ? 'Bağımsız doğrulama için 240 fps video gerekir.'
            : fast && line.length % 6
              ? 'Üç bandı da işaretle ya da bantsız devam et.'
              : '';
  const offerTape = fast && !analyzed && (!manual || adding) && !taping;
  const showTape = fast && taping && (analyzed || !manual || adding);
  const unseen = analyzed ? marks.findIndex((m, n) => suspect(n) && !seen.includes(n)) : -1;
  const ok = run && !why && unseen < 0;
  const askFoot = !auto || auto.foot == null;
  // The one action of the review: accept what is on screen for the selected moment and move on.
  const stepOn = () => {
    const empty = marks[slot] == null;
    if (shown !== marks[slot]) assign(slot, shown);
    if (slot === 8) return;
    if (!empty && shown === marks[slot]) return open(slot + 1);
    // A new mark continues from the frame on screen. A corrected one stays, so the coach sees the result.
    if (empty && marks[slot + 1] == null) setSlot(slot + 1);
  };
  const joints = analyzed && foot !== null ? SprintGeometry.used(slot, foot, fast && line.length === 6) : [];
  const body = analyzed && shown !== null ? SprintGeometry.corrected(poses.current[shown], shown, flips, fixes) : null;
  const own = fixes.filter((x) => x.i === shown);
  const readings = sprintReadings(form, slot);
  const openJoints = () => {
    const { width, height } = picture.current.bitmap,
      box = SprintGeometry.around(body, width, height);
    lens.current = { ...box, z: 1000 / Math.max(box.w, box.h), joints };
    setHeld(null);
    setPlacing(null);
    setFixing(true);
  };
  const closeJoints = () => {
    lens.current = null;
    setFixing(false);
  };
  const spot = (e) => {
    const [x, y, k] = locate(e),
      view = lens.current;
    return [view.x + x / view.z, view.y + y / view.z, k * view.z];
  };
  const put = (k, x, y, base) => {
    const { width, height } = picture.current.bitmap,
      inside = (v, full) => Math.round(10 * Math.min(full - 1, Math.max(0, v))) / 10;
    setFixes([
      ...base,
      { i: shown, k: SprintGeometry.source(k, shown, flips), x: inside(x, width), y: inside(y, height) },
    ]);
  };
  // The joint moves by as much as the finger does, so the finger does not have to cover it.
  const grab = (e) => {
    if (!ready || !e.isPrimary) return;
    const [x, y, k] = spot(e);
    let joint = placing,
      at = [x, y];
    if (placing !== null) {
      put(placing, x, y, fixes);
      setPlacing(null);
    } else {
      const near = joints
        .filter((n) => SprintGeometry.valid(body?.p[n]))
        .map((n) => [n, k * Math.hypot(body.p[n][0] - x, body.p[n][1] - y)])
        .sort((a, b) => a[1] - b[1])[0];
      if (!near || near[1] > 32) return;
      joint = near[0];
      at = body.p[joint];
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    hold.current = { joint, x, y, dx: at[0] - x, dy: at[1] - y, base: fixes };
    setHeld(joint);
  };
  const drag = (e) => {
    const h = hold.current;
    if (!h) return;
    const [x, y, k] = spot(e);
    // A tap that only selects must not count as a correction.
    if (!h.live && k * Math.hypot(x - h.x, y - h.y) < 3) return;
    h.live = true;
    put(h.joint, x + h.dx, y + h.dy, h.base);
  };
  const drop = (e) => {
    if (e.type === 'pointercancel' && hold.current) setFixes(hold.current.base);
    hold.current = null;
  };
  const sides = (
    <div className="sa-foot">
      İlk basan ayak
      {[0, 1].map((k) => (
        <button key={k} aria-pressed={foot === k} onClick={() => setFoot(k)}>
          {sprintFoot(k)}
        </button>
      ))}
    </div>
  );
  return (
    <>
      {!analyzed && !blind && (
        <div className="sa-mode">
          <div className="spd-switch" role="group" aria-label="Kare işaretleme">
            {['Otomatik', 'Elle'].map((name, n) => (
              <button
                key={name}
                aria-pressed={manual === !!n}
                disabled={busy !== null}
                onClick={() => {
                  setManual(!!n);
                  setAdding(false);
                  setFailure('');
                  jump(0);
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <small>
            {manual
              ? 'Basış ve kalkış karelerini sen işaretlersin. Açıları sonra ekleyebilirsin.'
              : 'Kareleri ve açıları model bulur, sen kontrol edersin.'}
          </small>
        </div>
      )}
      {!analyzed && (
        <div className={'sa-input' + (editRate ? '' : ' sa-rate')}>
          {editRate ? (
            <label>
              Çekim hızı (fps)
              <input
                type="number"
                min="1"
                step="any"
                placeholder={String(clip.rate)}
                value={fps}
                disabled={busy != null}
                onChange={(e) => {
                  setFps(e.target.value);
                  setFailure('');
                }}
              />
            </label>
          ) : (
            <span>
              Çekim hızı <b>{String(capture).replace('.', ',')} fps</b>
              <button
                className="sa-quiet"
                aria-label="Çekim hızını değiştir"
                disabled={busy != null}
                onClick={() => setEditRate(true)}
              >
                Değiştir
              </button>
            </span>
          )}
          <small>
            {editRate
              ? 'Kamera ayarındaki hızı yaz. Boş bırakırsan dosyadaki kullanılır.'
              : 'Dosyadan okundu.' + (clip.known || clip.fileFps >= 119 ? '' : ' Yalnız ağır çekim videosuysa değiştir.')}
            {fast && clip.gaps.length > 0 && ' Kare aralıkları düzensiz, süreler karelerin kendi zamanından hesaplanır.'}
          </small>
        </div>
      )}
      {capture > 0 && !fast && (
        <p className="sa-warning">
          120 fps altında yalnız açılar ölçülür, güvenleri düşüktür. Temas süresi ve frekans için en az 120 fps çek.
        </p>
      )}
      {odd && marking && !fixing && busy === null && (
        <div className="sa-warning sa-odd">
          <span>
            {odd.hz
              ? 'Adım frekansı ' + sprintNum(odd.hz) + ' Hz çıkıyor, çekim hızı ' + sprintNum(capture, 0) + ' fps olmayabilir.'
              : 'Video ağır çekim görünüyor.'}{' '}
            Adımlar {odd.fps} fps çekime uyuyor.
          </span>
          <button onClick={() => useRate(odd.fps)}>{odd.fps} fps kullan</button>
        </div>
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
          <p className="sa-lead">
            <b>
              {auto
                ? auto.marks.filter((n) => n != null).length + ' / 9 kare bulundu'
                : manual
                  ? 'Açılar eklendi, karelerin aynı'
                  : 'Kareleri elle işaretle'}
            </b>
            {marks.some((_, n) => suspect(n)) && <span className="sa-warning">Sarı karelerin güveni düşük</span>}
          </p>
        )}
        {referenceStep && marking && (
          <p>Modeli görmeden ilk ayağı ve dokuz kareyi işaretle. Ardından analizi başlat.</p>
        )}
        <div
          className={'sa-review' + (marking ? '' : ' sa-setup') + (fixing ? ' sa-fixing' : '')}
          onKeyDown={(e) => {
            if (
              !marking ||
              fixing ||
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
            {offerTape && (
              <div className="sa-tape">
                <span>Yerde bant varsa adım uzunluğu da ölçülür.</span>
                <button
                  className="sa-quiet"
                  onClick={() => {
                    setTaping(true);
                    jump(0);
                  }}
                >
                  Bantları işaretle
                </button>
              </div>
            )}
            {showTape && (
              <div className="sa-tape">
                <b>
                  {line.length === 6
                    ? '✓ ' + ['0', ...tape].join(' · ') + ' m'
                    : 'İlk karede ' + ['0', ...tape][line.length / 2] + ' m bandına dokun'}
                </b>
                {['Orta bant (m)', 'Son bant (m)'].map((name, n) => (
                  <label key={name}>
                    {name}
                    <input
                      inputMode="decimal"
                      value={tape[n]}
                      onChange={(e) => setTape(tape.map((x, i) => (i === n ? e.target.value : x)))}
                    />
                  </label>
                ))}
                {line.length < 6 && shown !== 0 && <button onClick={() => jump(0)}>İlk kareye dön</button>}
                {line.length > 0 && (
                  <button className="sa-quiet" aria-label="Bantları yeniden işaretle" onClick={() => markLine([])}>
                    Yeniden işaretle
                  </button>
                )}
                <button
                  className="sa-quiet"
                  onClick={() => {
                    markLine([]);
                    setTaping(false);
                    if (analyzed) jump(marks[slot] ?? 0);
                  }}
                >
                  Bantsız devam et
                </button>
                {analyzed && line.length === 6 && (
                  <button
                    onClick={() => {
                      setTaping(false);
                      jump(marks[slot] ?? 0);
                    }}
                  >
                    Bitti
                  </button>
                )}
                {pickError && <small role="alert">{pickError}</small>}
              </div>
            )}
            <canvas
              ref={canvas}
              tabIndex={0}
              aria-label="Video karesi"
              data-frame={shown}
              className={shown === 0 && showTape && line.length < 6 ? 'sa-pick' : ''}
              onClick={showTape ? pick : undefined}
              {...(fixing && { onPointerDown: grab, onPointerMove: drag, onPointerUp: drop, onPointerCancel: drop })}
            />
            {marking && !fixing && (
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
          {fixing && (
            <div className="sa-joints">
              <b>{eventLabel(slot)} · Noktaları düzelt</b>
              <div className="sa-readings">
                {sprintReadings(shape([]), slot).map(([name, model], n) => (
                  <div key={name}>
                    <span>{name}</span>
                    <b>{readings[n][1]}</b>
                    <small>Model {model}</small>
                  </div>
                ))}
              </div>
              <p role="status">
                {placing !== null
                  ? sprintJoint(placing) + ' nerede, videoda dokun.'
                  : held !== null
                    ? sprintJoint(held) + ' seçili. Sürükleyerek taşı.'
                    : 'Yanlış duran noktayı tutup doğru yere sürükle.'}
              </p>
              {joints.some((k) => !SprintGeometry.valid(body?.p[k])) && (
                <div className="sp-line">
                  Bulunamayan
                  {joints
                    .filter((k) => !SprintGeometry.valid(body?.p[k]))
                    .map((k) => (
                      <button key={k} aria-pressed={placing === k} onClick={() => setPlacing(placing === k ? null : k)}>
                        {sprintJoint(k)}
                      </button>
                    ))}
                </div>
              )}
              {slot !== 8 && <small>Gövde, iki omuzun ve iki kalçanın ortasından ölçülür. Sarı sol, mavi sağ.</small>}
              <div className="sa-change">
                <button
                  className="sa-quiet"
                  disabled={!own.length}
                  onClick={() => setFixes(fixes.filter((x) => x !== own.at(-1)))}
                >
                  Geri al
                </button>
                <button
                  className="sa-quiet"
                  disabled={!own.length}
                  onClick={() => setFixes(fixes.filter((x) => x.i !== shown))}
                >
                  Modelin noktalarına dön
                </button>
                <button className="sa-accept" onClick={closeJoints}>
                  Bitti
                </button>
              </div>
            </div>
          )}
          {marking && !fixing && (
            <div>
              {askFoot && sides}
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
              </div>
              <div className="sa-change">
                <div>
                  <b>{eventLabel(slot)}</b>
                  <small className={suspect(slot) ? 'sa-warning' : ''}>
                    {slot % 2 ? 'Ayağın yerden ayrıldığı ilk kare' : 'Ayağın yere değdiği ilk kare'}
                    {slot === 8 && !blind && ' · İsteğe bağlı'}
                  </small>
                  {fixes.some((x) => x.i === marks[slot]) && <small>Elle düzeltildi</small>}
                </div>
                {marks[slot] != null && readings.length > 0 && (
                  <div className="sa-readings">
                    {readings.map(([name, value]) => (
                      <div key={name}>
                        <span>{name}</span>
                        <b>{value}</b>
                      </div>
                    ))}
                  </div>
                )}
                {marks[slot] != null && joints.length > 0 && readings.some((x) => x[1].startsWith('—')) && (
                  <small className="sa-lost">— olan yerde model eklemi bulamadı. Noktaları düzelt ile yerleştir.</small>
                )}
                {joints.length > 0 && marks[slot] != null && !showTape && (
                  <button className="sa-quiet" disabled={!ready || shown !== marks[slot]} onClick={openJoints}>
                    Noktaları düzelt
                  </button>
                )}
                {slot === 8 && marks[8] != null && (
                  <button className="sa-quiet" onClick={() => assign(8, null)}>
                    Kaldır
                  </button>
                )}
                {auto?.marks[slot] != null && auto.marks[slot] !== marks[slot] && (
                  <button className="sa-quiet" onClick={() => jump(auto.marks[slot])}>
                    Öneriyi göster
                  </button>
                )}
                <button
                  className="sa-accept"
                  disabled={!ready || (slot === 8 && shown === marks[8])}
                  onClick={stepOn}
                >
                  {marks[slot] == null
                    ? 'Bu kareyi işaretle'
                    : shown !== marks[slot]
                      ? 'Bu kareyi kullan'
                      : slot === 8
                        ? 'Son kare'
                        : 'Doğru, sonraki'}
                </button>
              </div>
              {(analyzed || !blind) && (
                <details className="sa-tools" open>
                  <summary>Vücut açıları</summary>
                  {form ? (
                    <SprintAngles run={{ fps: capture, foot, marks, geometry: form }} bare />
                  ) : (
                    <small>
                      {analyzed
                        ? 'İlk basan ayağı seçip basış ve kalkış karelerini işaretleyince açılar burada çıkar.'
                        : 'İlk dört adımı işaretle, sonra Açıları da hesapla düğmesine bas.'}
                    </small>
                  )}
                </details>
              )}
              <details className="sa-tools">
                <summary>Adım süreleri</summary>
                {run ? (
                  <SprintIntervals run={run} />
                ) : (
                  <small>İlk dört adım işaretlenince görünür.</small>
                )}
              </details>
              {analyzed && (
                <details className="sa-tools">
                  <summary>Düzeltme araçları</summary>
                  {!askFoot && sides}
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
                  <div className="sp-line">
                    <button
                      disabled={!ready || flips.includes(shown)}
                      onClick={() => setSides([...flips, shown].sort((a, b) => a - b))}
                    >
                      Bu kareden sonra bacakları değiştir
                    </button>
                    {flips.length > 0 && (
                      <button onClick={() => setSides(flips.slice(0, -1))}>
                        Kare {flips.at(-1) + 1} değişimini geri al
                      </button>
                    )}
                    {fast && (
                      <button
                        onClick={() => {
                          setTaping(true);
                          jump(0);
                        }}
                      >
                        {line.length ? 'Bantları düzenle' : 'Bantları işaretle'}
                      </button>
                    )}
                    <button
                      onClick={() => {
                        if (confirm('Analiz ve işaretler sıfırlansın mı?')) retry();
                      }}
                    >
                      Baştan başla
                    </button>
                  </div>
                  <small>İskelette sarı sol, mavi sağ bacaktır. Taraflar karışmışsa bacakları değiştir.</small>
                </details>
              )}
            </div>
          )}
        </div>
        {busy == null && !fixing && (
          <div className="sa-submit">
            <small role="status">
              {canAnalyze && !marking
                ? prompt || 'Video bu cihazda analiz edilir.'
                : (canAnalyze && prompt) ||
                  why ||
                  (unseen >= 0 ? 'Kaydetmeden önce ' + eventLabel(unseen) + ' karesine bak.' : '')}
            </small>
            {!analyzed && !blind && manual && (
              <button
                className="sa-quiet"
                disabled={!ready || (!adding && !ok)}
                onClick={() => {
                  setAdding(!adding);
                  setFailure('');
                  jump(adding ? (marks[slot] ?? 0) : 0);
                }}
              >
                {adding ? 'Açısız devam et' : 'Açıları da hesapla'}
              </button>
            )}
            {canAnalyze ? (
              <button
                className="sp-main"
                disabled={!ready || !!prompt || (referenceStep && !ok)}
                onClick={start}
              >
                {referenceStep ? 'Kontrol ettim, analiz et' : adding ? 'Açıları hesapla' : 'Analiz et'}
              </button>
            ) : (
              <button className="sp-main" disabled={!ok || !ready} onClick={saveResult}>
                {requireReview ? 'Kontrol ettim, kaydet' : 'Denemeyi kaydet'}
              </button>
            )}
          </div>
        )}
      </fieldset>
    </>
  );
}
