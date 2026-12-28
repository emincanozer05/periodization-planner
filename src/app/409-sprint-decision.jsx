// Karar ekranı: 7 ölçüm, en fazla 3 öncelik. Bütün etiketler SprintRules'tan gelir, burada karar yoktur.
const SPD_GUIDE = [
  ['Fotosel', '0, 5, 10 ve 20 m. Başlangıç çizgisi ilk kapının 0,5 m gerisinde, kapılar kalça yüksekliğinde.'],
  ['Kamera', '240 fps, 1080p, sabit tripod. 2,5–3 m işaretinin hizasında, hatta dik, 8–10 m uzakta, 1,0–1,1 m yükseklikte. Yakınlaştırma yok, pozlama ve odak kilitli.'],
  ['Kadraj', 'İlk 5 m ve ilk 3–4 adım baştan sona görünmeli. Zemine her metrede bant, kadraja 1 m referans çubuğu koy.'],
  ['Işık', 'Salon ışığında titreşim varsa enstantaneyi 50 Hz ile uyumlu seç (1/100 veya 1/200).'],
  ['Sporcu', 'Aynı ayakkabı, şort veya tayt. Diz ve ayak bileği görünmeli. Her testte boy ve kilo yeniden ölçülür.'],
  ['Başlangıç', 'Ayakta, iki nokta. Hep aynı ayak önde, sporcu kendi istediği anda çıkar.'],
  ['Deneme', '15–20 dk ısınma, ardından 3 maksimal deneme, aralarda 2–3 dk dinlenme.'],
  ['Değer', 'Sürelerde en iyi deneme, video ölçümlerinde en iyi iki denemenin ortalaması. Tek denemeden açı yorumlanmaz.'],
  ['Kendi eşiğin', '15 veya daha fazla sporcuyu 48–72 saat arayla iki kez ölç. Eşikler o zaman takımın kendi ölçüm hatasından hesaplanır.'],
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
function SpdLabel({ row }) {
  const l = SprintRules.LABELS[row.label];
  if (!l) return '—';
  return (
    <i className={'spd-tag ' + row.label}>
      <span aria-hidden="true">{l.sym}</span> {row.context ? 'BAĞLAM' : l.text}
    </i>
  );
}
const SpdStatus = ({ status }) =>
  status ? <i className={'spd-tag s-' + status}>{SprintRules.STATUS[status]}</i> : <span>—</span>;
function SpdValue({ row, which }) {
  const v = row[which],
    parts = row[which === 'cur' ? 'parts' : 'prevParts'];
  if (parts && parts.some((x) => x != null) && v != null)
    return parts.map((x) => SprintRules.show(x, 0) + '°').join(' / ');
  return SprintRules.value(row.m, v);
}
const spdSide = (a) =>
  a ? (a.side ? 'Sağ' : 'Sol') + ' %' + Math.round(a.pct) + ' uzun' : '—';

function SprintTableMain({ res, day }) {
  const times = res.rows.filter((r) => r.m.kind === 'time'),
    video = res.rows.filter((r) => r.m.kind === 'video'),
    rows = video.some((r) => r.label) ? [...times, ...video] : times;
  return (
    <table className="spd-table">
      <thead>
        <tr>
          {['Metrik', 'Bugün', 'Önceki', 'Değişim', 'Gerçek mi?', 'Durum', 'Sağ/Sol'].map((x) => (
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
              <SpdValue row={r} which="cur" />
              {r.date && r.date !== day && <small>{spdDay(r.date)}</small>}
            </td>
            <td data-l="Önceki" className="n dim">
              <SpdValue row={r} which="prev" />
            </td>
            <td data-l="Değişim" className="n">
              {SprintRules.change(r.m, r.d)}
            </td>
            <td data-l="Gerçek mi?">
              <SpdLabel row={r} />
              {r.why ? (
                <small>{r.why}</small>
              ) : (
                r.thr != null && (
                  <small>
                    eşik {SprintRules.value(r.m, r.thr)} · güven {SprintRules.TRUST[r.trust]}
                  </small>
                )
              )}
            </td>
            <td data-l="Durum" className={r.status ? '' : 'none'}>
              <SpdStatus status={r.status} />
            </td>
            <td data-l="Sağ/Sol" className={r.asym ? '' : 'none'}>
              {r.id === 'contact' ? spdSide(r.asym) : '—'}
              {r.asym && <small>{r.asym.met >= 2 ? r.asym.met + '/3 koşul' : 'bilgi'}</small>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SprintDecision({ ath, res, updAth, onVideo }) {
  const day = res.last?.date,
    saved = ath.sprintText,
    current = saved && saved.stamp === SprintRules.stamp(res) ? saved : null;
  const [open, setOpen] = useState(false);
  if (!res.count)
    return (
      <div className="spd">
        <p className="spd-line">Henüz sprint ölçümü yok.</p>
        <p>
          Test ve Değerlendirme ekranından 5, 10 ve 20 m sürelerini gir. Nedeni görmek için yandan 240 fps video
          ekle.
        </p>
        <SprintGuide />
      </div>
    );
  const hasVideo = res.rows.some((r) => r.m.kind === 'video' && r.label),
    { around, group } = res;
  const place = [ath.ageCategory === 'Senior' ? 'A Takım' : ath.ageCategory, POS_FULL[posOf(ath.position)] || ath.position]
    .filter(Boolean)
    .join(' · ');
  const facts = [
    ['Sporcu', [ath.name, place].filter(Boolean).join(' · ')],
    ['Olgunlaşma', group.text + (group.offset != null ? ' (' + (group.offset > 0 ? '+' : '') + SprintRules.show(group.offset, 1).replace('-', '−') + ' yıl, tahmin)' : '')],
    ['Test ' + res.count, spdDay(day)],
    ['Güven', res.trust == null ? 'İlk ölçüm' : SprintRules.TRUST[res.trust]],
  ];
  const next = res.retest.map(spdDay).join(' – ');
  const load = Math.round(around.load);
  const pain = [...new Set(around.pain.map((p) => ctLabelIn(p.tag, true)))].join(', ');
  return (
    <div className="spd">
      <div className="spd-head">
        {facts.map(([k, x]) => (
          <div key={k}>
            {k}
            <b>{x}</b>
          </div>
        ))}
      </div>
      <p className="spd-line">{current ? current.one : res.text}</p>
      {res.top.length > 0 && (
        <ol className="spd-top" aria-label="Öncelikler">
          {res.top.map((p, i) => (
            <li key={p.code}>
              <b>
                {i + 1}. {p.row.m.name}
              </b>
              <SpdStatus status={p.status} />
              <span>{p.row.reason}</span>
              {p.also.length > 0 && <small>Aynı öneri: {p.also.join(', ')}</small>}
            </li>
          ))}
        </ol>
      )}
      <SprintTableMain res={res} day={day} />
      {!hasVideo && (
        <p className="spd-note">
          Temas süresi, frekans ve açılar "neden?" sorusunu yanıtlar, bu sporcuda henüz yok.
          {onVideo && <button onClick={onVideo}>Yandan video ekle</button>}
        </p>
      )}
      <div className="spd-do">
        <section>
          <h4>Ne yapmalı</h4>
          {res.top.length ? (
            res.top.map((p) => (
              <div key={p.code}>
                <b>{p.action.title}</b>
                <span>{p.action.weeks}</span>
                <small>
                  Olası neden: {p.action.cause}. Önce doğrula: {p.action.verify}.
                </small>
                <small>
                  {p.action.evidence} {p.young && p.action.young}
                </small>
              </div>
            ))
          ) : (
            <span>
              {res.rows.some((r) => ['up', 'same', 'down'].includes(r.label))
                ? 'Programı değiştirmek için bir neden yok.'
                : 'Öneri için önce kıyaslanabilir ikinci bir ölçüm gerekiyor.'}
            </span>
          )}
        </section>
        <section>
          <h4>Ne zaman yeniden test</h4>
          <b>{res.weeks.join('–')} hafta sonra</b>
          <span>{next}</span>
          <small>Aynı ayakkabı, aynı ön ayak, aynı kapı düzeni.</small>
        </section>
        <section>
          <h4>Bağlam · {spdDay(day)}</h4>
          <span>Hazırlık: {around.ready == null ? 'kayıt yok' : SprintRules.show(around.ready, 1) + ' / 5'}</span>
          <span>Ağrı: {pain || 'bildirim yok'}</span>
          <span>Önceki 7 gün yükü: {load ? load + ' AU' : 'kayıt yok'}</span>
        </section>
      </div>
      <SprintTexts key={SprintRules.stamp(res)} ath={ath} res={res} current={current} updAth={updAth} />
      <details className="sp-more" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>Detayı aç</summary>
        {open && <SprintDetail ath={ath} res={res} updAth={updAth} />}
      </details>
      <SprintGuide />
    </div>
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

function SprintDetail({ ath, res, updAth }) {
  const { group } = res;
  const test = (ath.tests || [])
    .filter((t) => t.date && fvSprint(fvBodyMass(t, ath), fvSprintPoints(t)).ok)
    .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const fv = test && fvSprint(fvBodyMass(test, ath), fvSprintPoints(test));
  const used = res.list.filter((s) => s.used).at(-1);
  const avg = (key) => {
    const v = (used?.used || []).map((r) => r.v?.[key]).filter(Number.isFinite);
    return v.length ? v.reduce((a, b) => a + b) / v.length : null;
  };
  const norm = ath.sex === 'M' && group.age ? SPD_NORMS.find(([to]) => group.age < to) : null;
  const best = (r) => (r.m.better < 0 ? Math.min : Math.max)(...r.history.map((h) => h.v));
  const tiles = [
    fv && ['F0', SprintRules.show(fv.F0rel, 2) + ' N/kg'],
    fv && ['V0', SprintRules.show(fv.V0, 2) + ' m/sn'],
    fv && ['Pmax', SprintRules.show(fv.Pmaxrel, 1) + ' W/kg'],
    avg('split') != null && ['Uyluklar arası, 1. adım ayrılma', SprintRules.show(avg('split'), 0) + '°'],
    avg('reach') != null && ['Temas mesafesi, 1. adım', SprintRules.show(100 * avg('reach'), 0).replace('-', '−') + ' cm'],
  ].filter(Boolean);
  const shown = res.rows.filter((r) => r.history.length);
  const runs = (ath.sprintRuns || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1) || a.trial - b.trial);
  const remove = (id) =>
    confirm('Bu denemenin ölçümleri sporcu kaydından silinsin mi?') &&
    updAth(ath.id, (a) => ({ sprintRuns: (a.sprintRuns || []).filter((r) => r.id !== id) }));
  return (
    <div className="spd-detail">
      <h4>Test geçmişi</h4>
      <div className="sp-scroll">
        <table>
          <thead>
            <tr>
              <th>Tarih</th>
              {shown.map((r) => (
                <th key={r.id}>{r.m.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {res.list
              .slice(-8)
              .reverse()
              .map((s) => (
                <tr key={s.date}>
                  <td>{spdDay(s.date)}</td>
                  {shown.map((r) => (
                    <td key={r.id}>
                      <SpdValue row={{ m: r.m, cur: s.v[r.id], parts: s.parts?.[r.id] }} which="cur" />
                    </td>
                  ))}
                </tr>
              ))}
            <tr>
              <th scope="row">En iyi</th>
              {shown.map((r) => (
                <td key={r.id}>{r.m.kind === 'time' ? SprintRules.value(r.m, best(r)) : '—'}</td>
              ))}
            </tr>
            {shown.some((r) => r.median != null) && (
              <tr>
                <th scope="row">Grup ortancası</th>
                {shown.map((r) => (
                  <td key={r.id}>
                    {r.median != null ? SprintRules.value(r.m, r.median) + ' (n=' + r.peers + ')' : '—'}
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <small>Grup: aynı olgunlaşma grubundaki takım arkadaşları, son 12 ay. En az 5 sporcu gerekir.</small>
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
      {norm ? (
        <p>
          Dış veri: {norm[1]} · 10 m {norm[2]} sn · 20 m {norm[3]} sn ({norm[4]}). Kapı ve çıkış düzeni farklı
          olduğu için doğrudan kıyaslanmaz.
        </p>
      ) : (
        ath.sex !== 'F' && <p>Dış veri için doğum tarihi ve cinsiyet gerekir.</p>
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
      <h4>Etiketler nasıl konuyor</h4>
      <small>
        Değişim, ölçüm hatasından (MDC95) ve takım içi en küçük anlamlı farktan (SWC) büyükse gerçek sayılır.{' '}
        {res.rows.some((r) => r.own)
          ? 'Bazı eşikler takımın kendi test–tekrar test verisinden hesaplandı.'
          : 'Eşikler şimdilik geçici literatür değerleridir: süreler 0,094 sn, temas ve frekans için deneme başına %10 değişkenlik, açılar 5°. 5 m ve 10–20 m için 20 m değeri, frekans için temas süresinin değeri varsayıldı.'}
      </small>
      <small>
        ÖNCELİK: iki test üst üste gerileme ya da olgunlaşma grubunun en yavaş %20'si ile birlikte kendi
        aralığından çıkan bir neden ölçümü. İZLE: tek gerileme, iki testte biriken düşüş veya sağ–sol farkında üç
        koşuldan ikisi (büyüklük, tekrar, başka bulguyla destek). Ağrı ya da düşük hazırlık varken görülen gerileme
        BAĞLAM olarak işaretlenir.
      </small>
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
  const h = row.history.slice(-4).map((x) => x.v);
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
        <div className="sp-line" role="group" aria-label="Olgunlaşma grubu">
          {[['', 'Tümü'], ...groups].map(([id, text]) => (
            <button key={id} aria-pressed={group === id} onClick={() => setGroup(id)}>
              {text}
            </button>
          ))}
        </div>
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

// ---- Videodan kayda: olay kareleri antrenör onayından geçmeden ölçüm eklenmez ----
function SprintConfirm({ v, meta, setMeta, update, show, runs, id, add }) {
  const s = useMemo(() => SprintMath.start(v), [v]);
  const list = s.marks.flatMap((m, j) => [
    { e: m.on, text: j + 1 + '. adım · ilk temas' },
    { e: m.off, text: j + 1 + '. adım · ayrılma' },
  ]);
  const set = (e, patch, moved) =>
    update({
      events: v.events.map((x) => (x === e ? { ...x, ...patch } : x)).sort((a, b) => a.i - b.i),
      ...(moved && {
        undo: [...(v.undo || []).slice(-14), { events: v.events, ground: v.ground, frames: v.frames, threshold: v.threshold }],
        edits: [...(v.edits || []), { time: v.frames[patch.i].t, fields: ['events'] }],
      }),
    });
  const nudge = (e, d) => {
    const i = Math.max(0, Math.min(v.frames.length - 1, e.i + d));
    if (i === e.i) return;
    set(e, { i, ok: false }, true);
    show(v.frames[i].t);
  };
  const left = list.filter((x) => !x.e?.ok).length,
    exists = runs.some((r) => r.id === id);
  const values = [
    ['contact', s.v.contact, null],
    ['hz', s.v.hz, null],
    ['trunk', s.v.trunk1, s.v.trunk3],
    ['shin', s.v.shin1, s.v.shin2],
  ].map(([k, a, b]) => {
    const m = SprintRules.metric(k);
    return [m, m.parts ? [a, b].map((x) => (x == null ? '—' : SprintRules.show(x, 0) + '°')).join(' / ') : SprintRules.value(m, a)];
  });
  const any = values.some(([, x]) => /\d/.test(x)),
    t10 = meta.t10 === '' || meta.t10 == null ? null : Number(String(meta.t10).replace(',', '.')),
    badTime = t10 != null && !(t10 > 0.8 && t10 < 6);
  function save() {
    const cut = (x, n) => (Number.isFinite(x) ? +x.toFixed(n) : null);
    add({
      id,
      date: meta.date,
      trial: meta.trial,
      distance: meta.distance,
      protocol: meta.protocol.trim(),
      t10,
      front: s.front,
      fps: s.fps ? Math.round(s.fps) : null,
      square: !!meta.square,
      c: s.c.map((x) => cut(x, 1)),
      v: Object.fromEntries(Object.entries(s.v).map(([k, x]) => [k, cut(x, 2)])),
      source: v.manual ? 'manual' : v.edits?.length ? 'edited' : 'automatic',
      at: new Date().toISOString(),
    });
  }
  return (
    <section className="spd-confirm" aria-label="İlk 3 adım onayı">
      <h4>İlk 3 adımı onayla</h4>
      {!s.complete ? (
        <p>
          İlk üç adımın teması ve ayrılması sırayla bulunamadı. Eksik olayı "Elle düzelt" bölümünden ekle, fazla
          olanı sil.
        </p>
      ) : (
        <>
          <p>Otomatik işaretler öneridir. Her kareye git, gerekirse kaydır, doğruysa onayla.</p>
          <div className="spd-marks">
            {list.map(({ e, text }) => (
              <div key={text} className={e.ok ? 'ok' : ''}>
                <button onClick={() => show(v.frames[e.i].t)}>
                  {text} <small>{sprintFoot(e.foot)} · {sprintNum(v.frames[e.i].t, 3)} sn</small>
                </button>
                <button aria-label={text + ' bir kare geri'} onClick={() => nudge(e, -1)}>
                  −1
                </button>
                <button aria-label={text + ' bir kare ileri'} onClick={() => nudge(e, 1)}>
                  +1
                </button>
                <button aria-pressed={!!e.ok} aria-label={text + ' onayla'} onClick={() => set(e, { ok: !e.ok })}>
                  {e.ok ? 'Onaylı' : 'Onayla'}
                </button>
              </div>
            ))}
          </div>
          <div className="spd-head">
            {values.map(([m, x]) => (
              <div key={m.id}>
                {m.name}
                <b>{x}</b>
              </div>
            ))}
          </div>
          {s.fps != null && s.fps < 120 && (
            <p role="alert">Bu video {Math.round(s.fps)} fps. Temas ve frekans belirsiz sayılacak, 240 fps çek.</p>
          )}
          <div className="sp-grid">
            <label>
              Bu denemenin 0–10 m süresi · sn (isteğe bağlı)
              <input inputMode="decimal" value={meta.t10 ?? ''} onChange={(e) => setMeta({ t10: e.target.value })} />
            </label>
          </div>
          <label>
            <input type="checkbox" checked={!!meta.square} onChange={(e) => setMeta({ square: e.target.checked })} />{' '}
            Kamera koşu hattına dik ve sabitti, yakınlaştırma yoktu
          </label>
          {!meta.square && <small>İşaretlenmezse açılar, temas ve frekans belirsiz sayılır.</small>}
          <div className="sp-line">
            <button className="sp-main" disabled={left > 0 || !any || badTime || !meta.date} onClick={save}>
              {exists ? 'Sporcu kaydını güncelle' : 'Ölçümleri sporcu kaydına ekle'}
            </button>
            <span role="status">
              {left > 0
                ? left + ' kare onay bekliyor'
                : badTime
                  ? '0–10 m süresini kontrol et'
                  : !any
                    ? 'Eklenecek ölçüm yok. Yavaşlatma oranını ve noktaları kontrol et.'
                    : exists
                      ? 'Kayıtta. Karar ekranı en iyi iki denemenin ortalamasını kullanır.'
                      : ''}
            </span>
          </div>
        </>
      )}
    </section>
  );
}
