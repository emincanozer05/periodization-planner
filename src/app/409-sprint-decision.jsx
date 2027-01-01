// Sonuç ekranı: tek cümle, en fazla 3 öncelik, tablo, kapalı detay. Bütün etiketler SprintRules'tan gelir, burada karar yoktur.
const SPD_GUIDE = [
  ['Fotosel', '0, 5, 10 ve 20 m. Başlangıç çizgisi ilk kapının 0,5 m gerisinde, kapılar kalça yüksekliğinde.'],
  ['Kamera', '240 fps, 1080p, sabit tripod. 2,5–3 m işaretinin hizasında, hatta dik, 8–10 m uzakta, 1,0–1,1 m yükseklikte. Yakınlaştırma yok, pozlama ve odak kilitli.'],
  ['Kadraj', 'İlk 5 m ve ilk 3–4 adım baştan sona görünmeli. Zemine her metrede bant, kadraja 1 m referans çubuğu koy.'],
  ['Işık', 'Salon ışığında titreşim varsa enstantaneyi 50 Hz ile uyumlu seç (1/100 veya 1/200).'],
  ['Sporcu', 'Aynı ayakkabı, şort veya tayt. Diz ve ayak bileği görünmeli. Her testte boy ve kilo yeniden ölçülür.'],
  ['Başlangıç', 'Ayakta, iki nokta. Hep aynı ayak önde, sporcu kendi istediği anda çıkar.'],
  ['Deneme', '15–20 dk ısınma, ardından 3 maksimal deneme, aralarda 2–3 dk dinlenme.'],
  ['Değer', 'Sürelerde en iyi geçerli deneme, video ölçümlerinde en az iki denemenin ortalaması. 10–20 m aynı denemenin 0–20 ve 0–10 m farkıdır.'],
  ['Aynı koşul', 'Yalnızca başlangıç mesafesi, fotosel düzeni, zemin ve çekim fps aynı olan testler kıyaslanır.'],
  ['Kendi eşiğin', 'Aynı gün en az 10 sporcu 2 deneme koşarsa geçici eşik, en az 15 sporcu birkaç gün arayla tekrar test yapıp "tekrar test" işaretlenirse kalıcı eşik takımın kendi verisinden hesaplanır.'],
];
// Yalnız bağlam: farklı kapı ve çıkış düzeni nedeniyle doğrudan kıyaslanmaz. [üst yaş, grup, 10 m, 20 m, kaynak]
const SPD_NORMS = [
  [13, 'U13 erkek, Tunus', '2,15 ± 0,30', '3,86 ± 0,43', 'Children 2024'],
  [15, 'U15 erkek, Tunus', '2,06 ± 0,23', '3,65 ± 0,40', 'Children 2024'],
  [17, 'U17 erkek, Tunus', '2,02 ± 0,21', '3,45 ± 0,23', 'Children 2024'],
  [20, 'U20 erkek, Tunus', '1,89 ± 0,23', '3,30 ± 0,19', 'Children 2024'],
  [99, 'Yetişkin erkek, İspanya Liga EBA', '1,84 ± 0,10', '3,20 ± 0,16', 'Sports Medicine – Open 2022'],
];
const spdDay = (d) => (d ? fd(d) : '');
const SpdTag = ({ tag, kind }) => (
  <i className={'spd-tag ' + kind}>
    <span aria-hidden="true">{tag.sym}</span> {tag.text}
  </i>
);
function SpdLabel({ row }) {
  const l = SprintRules.LABELS[row.label];
  return l ? <SpdTag tag={l} kind={row.label} /> : '—';
}
const SpdStatus = ({ status }) =>
  status ? <i className={'spd-tag s-' + status}>{SprintRules.STATUS[status]}</i> : <span>—</span>;
const spdMin = () => SPRINT_CFG.team.min;
// Seviye: önce sporcunun kendi geçmişi, sonra takım. Söz ve simge her zaman birlikte.
function SpdLevel({ row }) {
  const { level, m } = row,
    pct = 100 * SPRINT_CFG.team.weak;
  const end = level === 'low' ? 0 : level === 'high' ? 1 : null;
  return (
    <>
      {SprintRules.LEVELS[level] ? (
        <SpdTag tag={SprintRules.LEVELS[level]} kind={'l-' + level} />
      ) : level ? (
        <SpdTag
          tag={{ sym: end == null ? '●' : '◆', text: end == null ? 'Takım aralığında' : 'Takıma göre ' + m.ends[end] }}
          kind="l-mid"
        />
      ) : null}
      {row.own && <small>{row.own}</small>}
      {level === 'weak' && <small>takımın en yavaş %{pct}'i</small>}
      {!level && row.label && (
        <small>
          {row.bare
            ? row.m.kind === 'time' ? 'Protokol eksik, takımla kıyaslanmaz' : 'Takımla kıyaslanmaz'
            : 'Takım verisi yetersiz (' + row.peers + '/' + spdMin() + ')'}
        </small>
      )}
    </>
  );
}

function SprintTableMain({ res, day }) {
  const shown = (kind) => res.rows.filter((r) => r.m.kind === kind);
  const rows = shown('video').some((r) => r.label) ? res.rows : shown('time');
  return (
    <table className="spd-table">
      <thead>
        <tr>
          {['Metrik', 'Bugün', 'Önceki', 'Fark', 'Gerçek değişim mi?', 'Durum'].map((x) => (
            <th key={x} scope="col">
              {x}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <th scope="row">
              {r.m.name}
              {r.m.sub && <small>{r.m.sub}</small>}
            </th>
            <td data-l="Bugün" className="n">
              {SprintRules.value(r.m, r.cur)}
              {r.date && r.date !== day && <small>{spdDay(r.date)}</small>}
            </td>
            <td data-l="Önceki" className="n dim">
              {SprintRules.value(r.m, r.prev)}
              {r.prevDate && <small>{spdDay(r.prevDate)}</small>}
            </td>
            <td data-l="Fark" className="n">
              {SprintRules.change(r.m, r.d)}
            </td>
            <td data-l="Gerçek değişim mi?">
              <SpdLabel row={r} />
              {r.why && <small>{r.why}</small>}
              {r.note && <small>{r.note}</small>}
              {!r.why && r.d != null && r.thr && (
                <small>
                  eşik {SprintRules.value(r.m, r.thr.v)}
                  {r.thr.provisional ? ' · geçici' : ''}
                </small>
              )}
            </td>
            <td data-l="Durum">
              <SpdLevel row={r} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SprintDecision({ ath, res, updAth }) {
  const day = res.last?.date,
    saved = ath.sprintText,
    current = saved && saved.stamp === SprintRules.stamp(res) ? saved : null;
  const [open, setOpen] = useState(false);
  const times = <SprintTimes key={ath.id} ath={ath} updAth={updAth} start={day} />;
  if (!res.count)
    return (
      <div className="spd">
        <p className="spd-line">Henüz sprint ölçümü yok.</p>
        <p>Fotosel sürelerini aşağıdan gir. Nedeni görmek için yandan 240 fps en az 2 deneme çek.</p>
        {times}
      </div>
    );
  const hasVideo = res.rows.some((r) => r.m.kind === 'video' && r.label),
    { group } = res;
  const facts = [
    res.count + '. test',
    spdDay(day),
    group.id !== 'adult' &&
      group.text +
        (group.offset != null
          ? ' (' + (group.offset > 0 ? '+' : '') + SprintRules.show(group.offset, 1).replace('-', '−') + ' yıl, tahmin)'
          : ''),
  ];
  return (
    <div className="spd">
      <p className="spd-line">{current ? current.one : res.text}</p>
      <small>{facts.filter(Boolean).join(' · ')}</small>
      {res.top.length > 0 && (
        <ol className="spd-top" aria-label="Öncelikler">
          {res.top.map((p, i) => (
            <li key={p.code + p.id}>
              <b>
                {i + 1}. {p.text}
              </b>
              <dl>
                <dt>Olası neden</dt>
                <dd>
                  {p.cause}
                  {p.action.video && <small>Kontrol: videoyu yeniden izle</small>}
                  {p.have.length > 0 && <small>Kontrol: {p.have.join(', ')}</small>}
                  {p.missing.length > 0 && <small>Doğrulanmadı, eksik test: {p.missing.join(', ')}</small>}
                </dd>
                <dt>Ne yapmalı</dt>
                <dd>{p.action.title}</dd>
                <dt>Yeniden test</dt>
                <dd>{spdDay(p.due)}</dd>
              </dl>
              {p.notes.map((x) => (
                <small key={x}>{x}</small>
              ))}
            </li>
          ))}
        </ol>
      )}
      {!res.top.length && (
        <p className="spd-note">
          {res.rows.some((r) => r.level || ['up', 'same'].includes(r.label))
            ? 'Öncelikli bir bulgu yok. Yeniden test: ' + spdDay(res.due) + '.'
            : 'Öncelik için kıyaslanabilir ikinci bir test ya da en az ' + spdMin() + ' sporcunun aynı protokolle verisi gerekiyor.'}
        </p>
      )}
      {res.watch.length > 0 && (
        <div className="spd-note">
          <span>
            <SpdStatus status="watch" /> {res.watch.map((w) => w.text).join(' · ')}
          </span>
        </div>
      )}
      <SprintTableMain res={res} day={day} />
      {!hasVideo && (
        <p className="spd-note">
          Temas süresi, frekans ve açılar "neden?" sorusunu yanıtlar, bu sporcuda henüz yok. Yandan video ekle.
        </p>
      )}
      {times}
      <details className="sp-more" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>Ayrıntılar</summary>
        {open && <SprintDetail ath={ath} res={res} updAth={updAth} />}
      </details>
      <SprintTexts key={SprintRules.stamp(res)} ath={ath} res={res} current={current} updAth={updAth} />
    </div>
  );
}

// ---- Fotosel süreleri ve protokol. Aynı günün test kaydına yazılır, eski kayda sonradan protokol eklenebilir ----
const spdTrial = () => ({ id: crypto.randomUUID(), t5: '', t10: '', t20: '', valid: true });
function spdEntry(ath, date) {
  const t = SprintRules.testOn(ath.tests, date),
    lab = t?.sprintLab,
    old = { t5: t?.sprintSplits?.t5 || '', t10: t?.sprintSplits?.t10 || '', t20: t?.sprint20m?.time || '' };
  return {
    date,
    known: !!t && (!!lab || Object.values(old).some(Boolean)),
    protocol: { start: '', gates: '', surface: '', ...(lab ? lab.protocol : t && Object.values(old).some(Boolean) ? {} : SprintRules.lastProtocol(ath)) },
    retest: !!lab?.retest,
    trials: lab?.trials?.length ? lab.trials : [{ ...spdTrial(), ...old }],
  };
}
function SprintTimes({ ath, updAth, start }) {
  const [e, setE] = useState(() => spdEntry(ath, fmt(new Date()))),
    [note, setNote] = useState('');
  const set = (p) => {
    setNote('');
    setE((x) => ({ ...x, ...p }));
  };
  const trial = (id, p) => set({ trials: e.trials.map((t) => (t.id === id ? { ...t, ...p } : t)) });
  const bad = (t) => {
    const raw = [t.t5, t.t10, t.t20],
      v = raw.map(SprintRules.num);
    if (raw.some((x, i) => String(x).trim() !== '' && !(v[i] > 0.5 && v[i] < 10))) return true;
    const seen = v.filter((x) => x != null);
    return seen.some((x, i) => i > 0 && x <= seen[i - 1]);
  };
  const filled = e.trials.filter((t) => [t.t5, t.t10, t.t20].some((x) => String(x).trim() !== '')),
    wrong = filled.some(bad);
  const input = (label, val, on, more) => (
    <label>
      {label}
      <input value={val ?? ''} onChange={(x) => on(x.target.value)} {...more} />
    </label>
  );
  const proto = (key, label, more) =>
    input(label, e.protocol[key], (v) => set({ protocol: { ...e.protocol, [key]: v } }), more);
  function save() {
    const trials = filled.map((t) => ({
        id: t.id, valid: t.valid !== false,
        t5: SprintRules.num(t.t5), t10: SprintRules.num(t.t10), t20: SprintRules.num(t.t20),
      })),
      start = SprintRules.num(e.protocol.start),
      entry = {
        date: e.date, retest: e.retest, trials,
        protocol: { start, gates: e.protocol.gates.trim(), surface: e.protocol.surface.trim() },
      };
    const clash = SprintRules.overwrites(SprintRules.testOn(ath.tests, e.date), trials);
    const name = { t5: '0–5 m', t10: '0–10 m', t20: '0–20 m' };
    if (
      clash.length &&
      !confirm(
        'Test ekranında bu gün için farklı değer var: ' +
          clash.map((c) => name[c.k] + ' ' + SprintRules.show(c.old) + ' → ' + SprintRules.show(c.next)).join(', ') +
          '. Değiştirilsin mi?',
      )
    )
      return;
    const blank = { ...makeTest(), date: e.date, year: parseD(e.date).getFullYear() };
    updAth(ath.id, (a) => ({ tests: SprintRules.saveTimes(a.tests, entry, blank) }));
    setE((x) => ({ ...x, known: true, trials: filled }));
    setNote('Kaydedildi.');
  }
  const lacking = ['start', 'gates', 'surface'].some((k) => String(e.protocol[k] ?? '').trim() === '');
  return (
    <details className="sp-more spd-times">
      <summary>Fotosel süresi gir</summary>
      <div className="sp-grid">
        {input('Test tarihi', e.date, (d) => d && (setNote(''), setE(spdEntry(ath, d))), { type: 'date' })}
        {proto('start', 'Çizginin ilk kapıya uzaklığı · m', { inputMode: 'decimal', placeholder: '0,5' })}
        {proto('gates', 'Fotosel düzeni', { list: 'spd-gates', placeholder: 'Tek ışınlı' })}
        {proto('surface', 'Zemin', { list: 'spd-surface', placeholder: 'Parke' })}
      </div>
      <datalist id="spd-gates">
        {['Tek ışınlı', 'Çift ışınlı'].map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      <datalist id="spd-surface">
        {['Parke', 'Sentetik salon zemini', 'Tartan', 'Suni çim'].map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      {e.known && <small>Bu günün kayıtlı süreleri açıldı. {start === e.date ? '' : 'Eski teste protokol eklersen kıyaslamaya girer.'}</small>}
      <div className="spd-trials">
        {e.trials.map((t, i) => (
          <div key={t.id} className={filled.includes(t) && bad(t) ? 'bad' : ''}>
            <b>Deneme {i + 1}</b>
            {[['t5', '0–5 m'], ['t10', '0–10 m'], ['t20', '0–20 m']].map(([k, x]) => (
              <label key={k}>
                {x} · sn
                <input inputMode="decimal" value={t[k] ?? ''} onChange={(ev) => trial(t.id, { [k]: ev.target.value })} />
              </label>
            ))}
            <label className="spd-valid">
              <input
                type="checkbox"
                checked={t.valid !== false}
                onChange={(x) => trial(t.id, { valid: x.target.checked })}
              />
              Geçerli
            </label>
            {e.trials.length > 1 && (
              <button
                className="sa-quiet"
                aria-label={'Deneme ' + (i + 1) + ' sil'}
                onClick={() => set({ trials: e.trials.filter((x) => x !== t) })}
              >
                Sil
              </button>
            )}
          </div>
        ))}
      </div>
      <button className="sa-quiet" onClick={() => set({ trials: [...e.trials, spdTrial()] })}>
        + Deneme ekle
      </button>
      <label>
        <input type="checkbox" checked={e.retest} onChange={(x) => set({ retest: x.target.checked })} /> Bu bir tekrar
        test (ölçüm hatasını bulmak için, antrenman etkisi beklenmeden)
      </label>
      <div className="sp-line">
        <button className="sp-main" disabled={!filled.length || wrong || !e.date} onClick={save}>
          Kaydet
        </button>
        <span role="status">
          {note ||
            (wrong
              ? 'Süreleri kontrol et: 0–5, 0–10 ve 0–20 m artarak gitmeli.'
              : lacking && filled.length
                ? 'Protokol eksik kalırsa bu test başka testle kıyaslanmaz.'
                : '')}
        </span>
      </div>
      <SprintGuide />
    </details>
  );
}

const SprintGuide = () => (
  <details className="sp-more">
    <summary>Test ve çekim protokolü</summary>
    <dl className="spd-guide">
      {SPD_GUIDE.map(([k, x]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{x}</dd>
        </div>
      ))}
    </dl>
  </details>
);

// Altı işaretli kare. Görüntü yalnızca taslağı bu cihazda duran denemede çizilir, sporcu kaydında görüntü yoktur.
const SPD_SLOTS = [1, 2, 3].flatMap((n) => [n + '. adım · temas', n + '. adım · kopuş']);
function SprintMarks({ run }) {
  const [shots, setShots] = useState([]),
    [note, setNote] = useState('');
  async function open() {
    setNote('Kareler hazırlanıyor…');
    let url;
    try {
      const { clips } = await SprintDrafts.load(run.id);
      url = URL.createObjectURL(clips['side.file']);
      const el = document.createElement('video');
      Object.assign(el, { muted: true, playsInline: true, preload: 'auto', src: url });
      const wait = (name) =>
        new Promise((ok, no) => {
          const late = setTimeout(no, 8000);
          el.addEventListener(name, () => (clearTimeout(late), ok()), { once: true });
          el.addEventListener('error', no, { once: true });
        });
      await wait('loadeddata');
      const out = [];
      for (const m of run.marks) {
        const ready = wait('seeked');
        el.currentTime = m.t + 0.00001;
        await ready;
        const c = document.createElement('canvas'),
          k = Math.min(1, 480 / el.videoWidth);
        c.width = el.videoWidth * k;
        c.height = el.videoHeight * k;
        c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
        out.push(c.toDataURL('image/jpeg', 0.8));
      }
      setShots(out);
      setNote('');
    } catch {
      setNote('Bu denemenin videosu bu cihazda değil. Arşive kaydedildiyse aşağıdaki listeden izleyebilirsin.');
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  }
  if (!run.marks?.length) return null;
  return (
    <div className="spd-shots">
      {run.marks.map((m, n) => (
        <figure key={n}>
          {shots[n] && <img src={shots[n]} alt={SPD_SLOTS[n]} />}
          <figcaption>
            {SPD_SLOTS[n]}
            <small>
              {sprintFoot(n === 2 || n === 3 ? 1 - run.front : run.front)} · kare {m.i}
            </small>
          </figcaption>
        </figure>
      ))}
      {!shots.length && <button onClick={open}>Kareleri göster</button>}
      {note && <small role="status">{note}</small>}
    </div>
  );
}
function SprintDetail({ ath, res, updAth }) {
  const { group, around, by } = res;
  const test = (ath.tests || [])
    .filter((t) => t.date && fvSprint(fvBodyMass(t, ath), fvSprintPoints(t)).ok)
    .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const fv = test && fvSprint(fvBodyMass(test, ath), fvSprintPoints(test));
  const norm = ath.sex === 'M' && group.age ? SPD_NORMS.find(([to]) => group.age < to) : null;
  const tiles = [
    fv && ['F0', SprintRules.show(fv.F0rel, 2) + ' N/kg'],
    fv && ['V0', SprintRules.show(fv.V0, 2) + ' m/sn'],
    fv && ['Pmax', SprintRules.show(fv.Pmaxrel, 1) + ' W/kg'],
  ].filter(Boolean);
  const every = [...res.rows, by.t20].filter((r) => r.label),
    timed = res.list.filter((s) => s.trials.length).at(-1),
    filmed = res.list.filter((s) => s.runs.length).at(-1),
    videoRows = SprintRules.METRICS.filter((m) => m.kind === 'video');
  const remove = (id) =>
    confirm('Bu denemenin ölçümleri sporcu kaydından silinsin mi?') &&
    updAth(ath.id, (a) => ({ sprintRuns: (a.sprintRuns || []).filter((r) => r.id !== id) }));
  const table = (heads, rows) => (
    <div className="sp-scroll">
      <table>
        <thead>
          <tr>
            {heads.map((x) => (
              <th key={x} scope="col">
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([key, ...cells]) => (
            <tr key={key}>
              {cells.map((x, i) => (
                <td key={i}>{x}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const pain = [...new Set(around.pain.map((p) => p.region))].length;
  const load = Math.round(around.load);
  const deg = (x) => (Number.isFinite(x) ? SprintRules.show(x, 0) + '°' : '—');
  const runs = (ath.sprintRuns || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1) || a.trial - b.trial);
  return (
    <div className="spd-detail">
      {filmed && (
        <>
          <h4>İşaretli kareler · {spdDay(filmed.date)}</h4>
          {filmed.runs.map((r) => (
            <div key={r.id}>
              <b>Deneme {r.trial}</b>
              {r.marks?.length ? <SprintMarks run={r} /> : <small>Bu denemede kare numarası kayıtlı değil.</small>}
            </div>
          ))}
        </>
      )}
      <h4>Deneme bazında değerler</h4>
      {timed &&
        table(
          [spdDay(timed.date), '0–5 m', '0–10 m', '10–20 m', '0–20 m'],
          timed.trials.map((t, i) => [
            i, 'Deneme ' + (i + 1), ...['t05', 't10', 't1020', 't20'].map((k) => SprintRules.value(by.t10.m, t[k])),
          ]),
        )}
      {filmed &&
        table(
          [spdDay(filmed.date), 'fps', 'Temas 1 / 2 / 3', ...videoRows.map((m) => m.name)],
          filmed.runs.map((r) => [
            r.id, 'Deneme ' + r.trial, r.fps || '—',
            (r.c || []).map((x) => SprintRules.show(x, 0)).join(' / ') + ' ms',
            ...videoRows.map((m) => SprintRules.value(m, r.v?.[m.id])),
          ]),
        )}
      <h4>Kullanılan eşikler</h4>
      {table(
        ['Metrik', 'Eşik', 'Kaynak', 'Durum'],
        every.map((r) => [
          r.id, r.m.name,
          r.thr ? SprintRules.value(r.m, r.thr.v) : '—',
          r.thr ? r.thr.text + (r.thr.note ? ' · ' + r.thr.note : '') : 'Eşik yok, değişim hükmü verilmez',
          r.thr ? (r.thr.provisional ? 'Geçici' : 'Kendi verimiz') : '—',
        ]),
      )}
      <small>
        Eşik = MDC95 (1,96 × √2 × tipik hata) ile SWC'nin (0,2 × takım SD) büyüğü. Fark eşiğe ulaşmadıkça gerçek değişim
        sayılmaz. Zayıf: takımın en yavaş %{100 * SPRINT_CFG.team.weak}'i. İyi: takım medyanından hızlı. Takım kıyası son{' '}
        {SPRINT_CFG.team.days} günde aynı protokolle ölçülen en az {spdMin()} sporcu ister.
      </small>
      <h4>Test geçmişi</h4>
      {table(
        ['Tarih', ...every.map((r) => r.m.name)],
        res.list.slice(-8).reverse().map((s) => [s.date, spdDay(s.date), ...every.map((r) => SprintRules.value(r.m, s.v[r.id]))]),
      )}
      <h4>Diğer açılar</h4>
      {filmed && filmed.runs.some((r) => r.v?.split != null || r.v?.reach != null)
        ? table(
            ['Deneme', 'Uyluklar arası, 1. kopuş', 'Temas mesafesi, 1. adım'],
            filmed.runs.map((r) => [
              r.id, r.trial, deg(r.v?.split),
              r.v?.reach != null ? SprintRules.show(100 * r.v.reach, 0).replace('-', '−') + ' cm' : '—',
            ]),
          )
        : null}
      <small>
        Videonun altındaki "Ayrıntılı açılar" bölümünde ötekiler durur. Oradaki gövde açısı temas anında ölçülür (eski
        yöntem), bu tablodaki kopuş anı değeriyle kıyaslanmaz.
      </small>
      <h4>Test günü · {spdDay(res.last.date)}</h4>
      <small>
        Hazırlık: {around.ready == null ? 'kayıt yok' : SprintRules.show(around.ready, 1) + ' / 5'} · Ağrı bildirimi:{' '}
        {pain ? pain + ' bölge' : 'yok'} · Önceki 7 gün yükü: {load ? load + ' AU' : 'kayıt yok'}
      </small>
      {group.offset != null && (
        <small>
          Olgunlaşma ofseti yaş ve boydan (Moore ve ark. 2015) tahmin edilir. Antropometri sekmesindeki kart oturma boyu
          da kullanan başka bir formülle hesaplar, iki değer farklı çıkabilir.
        </small>
      )}
      {tiles.length > 0 && (
        <>
          <h4>Ek ölçümler</h4>
          <div className="spd-head">
            {tiles.map(([k, x]) => (
              <div key={k}>
                {k}
                <b>{x}</b>
              </div>
            ))}
          </div>
          <small>
            F0, V0 ve Pmax fotosel sürelerinden hesaplanır, yalnızca sporcunun kendi içinde kıyaslanır. Karar
            kurallarına girmez.
          </small>
        </>
      )}
      {norm && (
        <p>
          Dış veri: {norm[1]} · 10 m {norm[2]} sn · 20 m {norm[3]} sn ({norm[4]}). Kapı ve çıkış düzeni farklı
          olduğu için doğrudan kıyaslanmaz.
        </p>
      )}
      {runs.length > 0 && (
        <>
          <h4>Videodan eklenen denemeler</h4>
          <div className="spd-runs">
            {runs.map((r) => (
              <div key={r.id}>
                <span>
                  {spdDay(r.date)} · Deneme {r.trial} · {r.fps || '?'} fps ·{' '}
                  {r.square ? 'kamera dik' : 'diklik doğrulanmadı'}
                </span>
                <button onClick={() => remove(r.id)}>Sil</button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// Hazır cümleler kurallardan gelir. Yapay zekâ isteğe bağlıdır, adsız sayılarla çalışır ve denetimden geçer.
function SprintTexts({ ath, res, current, updAth }) {
  const [text, setText] = useState({
      one: current?.one || res.text,
      parent: current?.parent || res.parent,
      source: current?.source || 'rules',
    }),
    [busy, setBusy] = useState(false),
    [note, setNote] = useState('');
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const approved = !!current && current.one === text.one && current.parent === text.parent;
  async function write() {
    setBusy(true);
    setNote('');
    let next = { one: res.text, parent: res.parent, source: 'rules' },
      why = '';
    try {
      const { text: raw } = await askGeminiFallback(
        GEMINI_SEED_MODELS[0].id,
        SprintRules.SYSTEM,
        [{ role: 'user', content: JSON.stringify(SprintRules.findings(res)) }],
        { json: true, maxTokens: 1500, thinkingBudget: 0, temperature: 0.2 },
      );
      const out = SprintRules.check(raw, res);
      if (out.ok) next = { one: out.one, parent: out.parent, source: 'ai' };
      else why = 'Yapay zekâ metni denetimden geçmedi (' + out.why + '). Hazır metin kullanılıyor.';
    } catch (e) {
      why = 'Yapay zekâya ulaşılamadı, hazır metin kullanılıyor. ' + ((e && e.message) || '');
    }
    if (!alive.current) return;
    setText(next);
    setNote(why || 'Metin hazır. Okuyup onayla.');
    setBusy(false);
  }
  const approve = () => {
    updAth(ath.id, {
      sprintText: { ...text, stamp: SprintRules.stamp(res), at: new Date().toISOString() },
    });
    setNote('Onaylandı.');
  };
  const copy = () =>
    navigator.clipboard.writeText(text.parent).then(
      () => setNote('Metin kopyalandı.'),
      () => setNote('Kopyalanamadı. Metni seçip elle kopyala.'),
    );
  const field = (key, label, rows) => (
    <label>
      {label}
      <textarea
        rows={rows}
        maxLength="900"
        value={text[key]}
        disabled={busy}
        onChange={(e) => setText({ ...text, [key]: e.target.value })}
      />
    </label>
  );
  return (
    <details className="sp-more">
      <summary>Sporcu ve veli metni{approved ? ' · onaylı' : ''}</summary>
      {field('one', 'Antrenör özeti, tek cümle', 2)}
      {field('parent', 'Sporcuya ve aileye', 4)}
      <div className="sp-line">
        <button disabled={busy} onClick={write}>
          {busy ? 'Yazılıyor…' : 'Yapay zekâyla yaz'}
        </button>
        <button className="sp-main" disabled={busy || approved || !text.one.trim() || !text.parent.trim()} onClick={approve}>
          {approved ? 'Onaylandı' : 'Onayla'}
        </button>
        <button disabled={!approved} onClick={copy}>
          Aile metnini kopyala
        </button>
        <span role="status">{note}</span>
      </div>
      <small>
        Yapay zekâya yalnızca sayılar, yaş ve etiketler gider. Ad, video, ağrı ve sağlık bilgisi gitmez. Metin onaydan sonra
        kopyalanır, kendiliğinden kimseye gönderilmez.
      </small>
    </details>
  );
}

// ---- Takım ----
function SpdSpark({ row }) {
  // Yalnızca bugünküyle aynı protokolle yapılan testler çizilir.
  const h = row.history.filter((x) => x.same).slice(-4).map((x) => x.v);
  if (h.length < 2) return null;
  const [lo, hi] = [Math.min(...h), Math.max(...h)],
    pts = h.map((v, i) => [3 + (i * 58) / (h.length - 1), hi > lo ? 3 + ((v - lo) / (hi - lo)) * 14 : 10]);
  return (
    <svg className="spd-spark" width="64" height="20" viewBox="0 0 64 20" role="img"
      aria-label={'Son ' + h.length + ' test: ' + h.map((v) => SprintRules.show(v)).join(', ') + ' sn'}>
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x={pts.at(-1)[0] - 2.5} y={pts.at(-1)[1] - 2.5} width="5" height="5" fill="currentColor" />
    </svg>
  );
}
function SprintTeam({ ctx }) {
  const [group, setGroup] = useState('');
  const all = useMemo(() => ctx.rows.map((r) => ({ ath: r.ath, res: SprintRules.evaluate(r.ath, ctx) })), [ctx]);
  const tested = all.filter((x) => x.res.count),
    missing = all.length - tested.length;
  const groups = [...new Map(tested.filter((x) => x.res.group.id).map((x) => [x.res.group.id, x.res.group.text]))];
  const order = { first: 0, watch: 1, ok: 2 },
    rank = (x) => order[x.res.status] ?? 3;
  const rows = tested
    .filter((x) => !group || x.res.group.id === group)
    .sort((a, b) => rank(a) - rank(b) || (a.ath.name || '').localeCompare(b.ath.name || '', 'tr'));
  if (!tested.length) return <p>Takımda sprint testi olan sporcu yok.</p>;
  const cell = (r) => (
    <>
      {SprintRules.value(r.m, r.cur)}
      {(r.label === 'up' || r.label === 'down') && (
        <i className={'spd-arrow ' + r.label} aria-hidden="true">
          {SprintRules.LABELS[r.label].sym}
        </i>
      )}
    </>
  );
  return (
    <div className="spd">
      {groups.length > 1 && (
        <label className="spd-group">
          Olgunlaşma grubu
          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            {[['', 'Tümü'], ...groups].map(([id, text]) => (
              <option key={id} value={id}>
                {text}
              </option>
            ))}
          </select>
        </label>
      )}
      <table className="spd-table spd-team">
        <thead>
          <tr>
            {['Sporcu', '0–10 m', '10–20 m', 'Son 4 test', 'Son değişim gerçek mi?', 'Durum'].map((x) => (
              <th key={x} scope="col">
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ ath, res }) => (
            <tr key={ath.id}>
              <th scope="row">
                {ath.name}
                <small>
                  {res.group.text} · {spdDay(res.last.date)}
                </small>
              </th>
              <td data-l="0–10 m" className="n">
                {cell(res.by.t10)}
              </td>
              <td data-l="10–20 m" className="n">
                {cell(res.by.t1020)}
              </td>
              <td data-l="Son 4 test">
                <SpdSpark row={res.by.t10} />
              </td>
              <td data-l="Son değişim gerçek mi?">
                {res.lead ? <SpdLabel row={res.lead} /> : '—'}
                {res.lead && <small>{res.lead.m.name}</small>}
              </td>
              <td data-l="Durum">
                <SpdStatus status={res.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <small>
        Öncelikli sporcular üstte. Çizgi 0–10 m süresini gösterir, yukarısı daha hızlıdır.
        {missing > 0 && ' Sprint testi olmayan ' + missing + ' sporcu listede yok.'}
      </small>
    </div>
  );
}

// ---- Videodan kayda: ilk 3 adımın 6 karesi antrenör onayından geçmeden ölçüm eklenmez ----
function SprintConfirm({ v, meta, setMeta, update, show, now, runs, id, add }) {
  const s = useMemo(() => SprintMath.start(v), [v]);
  // null until the coach opens a moment, so the frame that happens to be on screen is never accepted by accident.
  const [slot, setSlot] = useState(null),
    [same, setSame] = useState(false);
  const set = (n, mark) => {
    const marks = s.list.map((x, k) => (k === n ? mark : v.marks?.[k] || null));
    update({ marks });
  };
  const open = (n) => {
    setSlot(n);
    setSame(false);
    if (s.list[n]) show(v.frames[s.list[n].i].t);
  };
  const accept = () => {
    // Two moments cannot share a frame: a second quick press must not confirm the next moment unseen.
    if (s.list.some((x, n) => n !== slot && x?.ok && x.i === now.current)) return setSame(true);
    setSame(false);
    const next = [1, 2, 3, 4, 5].map((k) => (slot + k) % 6).find((n) => !s.list[n]?.ok);
    set(slot, { i: now.current, ok: true });
    if (next == null) return;
    open(next);
  };
  const left = s.list.filter((x) => !x?.ok).length,
    exists = runs.some((r) => r.id === id);
  const values = SprintRules.METRICS.filter((m) => m.kind === 'video').map((m) => [m, s.v[m.id]]);
  const any = values.some(([, x]) => x != null),
    t10 = SprintRules.num(meta.t10),
    badTime = String(meta.t10 ?? '').trim() !== '' && !(t10 > 0.8 && t10 < 6);
  function save() {
    const cut = (x, n) => (Number.isFinite(x) ? +x.toFixed(n) : null);
    add({
      id,
      date: meta.date,
      trial: meta.trial,
      distance: meta.distance,
      protocol: (meta.protocol || '').trim(),
      start: SprintRules.num(meta.start),
      surface: (meta.surface || '').trim(),
      t10,
      front: s.front,
      fps: s.fps ? Math.round(s.fps) : null,
      square: !!meta.square,
      marks: s.list.map((x) => ({ i: x.i, t: cut(v.frames[x.i].t, 5) })),
      c: s.c.map((x) => cut(x, 1)),
      v: Object.fromEntries(Object.entries(s.v).map(([k, x]) => [k, cut(x, 2)])),
      source: v.edits?.length || v.marks ? 'edited' : 'automatic',
      at: new Date().toISOString(),
    });
  }
  if (v.manual)
    return (
      <section className="spd-confirm">
        <h4>İlk 3 adımı onayla</h4>
        <p>Bu video kare kare çözülemedi. Kare numarası olmadan temas süresi ve frekans hesaplanmaz.</p>
      </section>
    );
  const { good, min } = SPRINT_CFG.fps;
  return (
    <section className="spd-confirm" aria-label="İlk 3 adım onayı">
      <h4>İlk 3 adımı onayla</h4>
      <p>Bir kareyi aç, gerekirse videonun altındaki oklarla kaydır ve onayla. Sıradaki kare kendiliğinden açılır.</p>
      <div className="spd-marks">
        {SPD_SLOTS.map((text, n) => {
          const m = s.list[n];
          return (
            <button key={text} className={m?.ok ? 'ok' : ''} aria-pressed={slot === n} onClick={() => open(n)}>
              {text}
              <small>{m ? (m.ok ? '✓ ' : '') + 'kare ' + m.i : 'işaretlenmedi'}</small>
            </button>
          );
        })}
      </div>
      <div className="spd-accept">
        <small role="status">
          {same
            ? 'Bu kare başka bir ana ait. Oklarla doğru kareye ilerle.'
            : slot == null
            ? 'Başlamak için 1. adımın temasına dokun.'
            : slot % 2
              ? 'Kopuş: ayağın zeminden ayrıldığı ilk kare.'
              : 'Temas: ayağın zemine değdiği ilk kare.'}
        </small>
        <button disabled={slot == null} onClick={accept}>
          {slot == null ? 'Ekrandaki kareyi onayla' : SPD_SLOTS[slot] + ' bu kare'}
        </button>
      </div>
      <div className="sp-line">
        <label>
          İlk basan ayak
          <select value={s.front ?? ''} onChange={(e) => update({ front: +e.target.value })}>
            {s.front == null && <option value="">Seç</option>}
            {[0, 1].map((foot) => (
              <option key={foot} value={foot}>
                {sprintFoot(foot)}
              </option>
            ))}
          </select>
        </label>
        {(v.marks || v.front != null) && (
          <button
            className="sa-quiet"
            onClick={() => {
              setSlot(null);
              update({ marks: null, front: null });
            }}
          >
            Otomatik öneriye dön
          </button>
        )}
      </div>
      {s.fps != null && s.fps >= min && s.fps < good && (
        <p role="alert">
          Çekim {Math.round(s.fps)} fps. Bir karelik kayma {Math.round(1000 / s.fps)} ms eder, {good} fps çek.
        </p>
      )}
      {s.why && <p role="alert">{s.why}.</p>}
      <div className="spd-head">
        {values.map(([m, x]) => (
          <div key={m.id}>
            {m.name}
            <b>{SprintRules.value(m, x)}</b>
          </div>
        ))}
      </div>
      <small>Buradaki tibia açısı yataydan ölçülür, 90° diktir. Videonun yanındaki tabloda dikeyden, 0° diktir.</small>
      <div className="sp-grid">
        <label>
          Bu denemenin 0–10 m süresi · sn (isteğe bağlı)
          <input inputMode="decimal" value={meta.t10 ?? ''} onChange={(e) => setMeta({ t10: e.target.value })} />
        </label>
      </div>
      <label>
        <input type="checkbox" checked={!!meta.square} onChange={(e) => setMeta({ square: e.target.checked })} />{' '}
        Kamera koşu yönüne dik ve sabitti, yakınlaştırma yoktu
      </label>
      {!meta.square && <small>İşaretlenmezse açı sonuçları "Belirsiz" olur.</small>}
      <div className="sp-line">
        <button className="sp-main" disabled={left > 0 || !s.complete || !any || badTime || !meta.date} onClick={save}>
          {exists ? 'Sporcu kaydını güncelle' : 'Ölçümleri sporcu kaydına ekle'}
        </button>
        <span role="status">
          {left > 0
            ? left + ' kare onay bekliyor'
            : badTime
              ? '0–10 m süresini kontrol et'
              : exists
                ? 'Kayıtta. Sonuç için aynı gün en az ' + SPRINT_CFG.videoTrials + ' deneme gerekir.'
                : ''}
        </span>
      </div>
    </section>
  );
}
