function ApDetail({ r, ath, data, update, teams }) {
  const stats = apStats(r.sample.map((x) => x.v));
  const rel = r.rel,
    dir = apSign(r.direction);
  return (
    <div className="apd-detail">
      <strong>
        {r.cap?.name} · {r.tr} · {apRaw(r)} · {apPct(r.p)} · N={r.sample.length}
      </strong>
      <small>
        Kaynak · Test ve Değerlendirme {r.cur && fd(r.cur.date)} {r.cap ? ' · Kapasite için dolaylı gösterge' : ''}
      </small>
      <p>
        {dir > 0 ? 'Yüksek daha iyi' : dir < 0 ? 'Düşük daha iyi' : 'Betimleyici'} · Referans {apFmt(r.base)} {r.u}{' '}
        · Δ {apDelta(r)} · {r.status}
      </p>
      <p>
        {rel.reliable == null
          ? rel.mdc
            ? 'Değişim belirsiz'
            : 'Uygun güvenilirlik verisi bulunmuyor'
          : rel.reliable === 0
            ? 'Ölçüm hatası sınırlarında'
            : !dir
              ? 'MDC aşıldı'
              : rel.reliable > 0
                ? 'Güvenilir performans gelişimi'
                : 'Güvenilir performans gerilemesi'}{' '}
        · MDC {apFmt(rel.mdc)} {r.u} ·{' '}
        {rel.important == null
          ? 'SWC değerlendirilmedi'
          : rel.important
            ? 'Pratik olarak anlamlı değişim'
            : 'SWC altında'}
      </p>
      <details>
        <summary>
          Test geçmişi ve protokol · {r.good.length} geçerli, {r.bad.length} geçersiz
        </summary>
        {[...r.good, ...r.bad]
          .sort((a, b) => b.date.localeCompare(a.date))
          .map((x, i) => {
            const w = ath.wellness?.find((z) => z.date === x.date),
              id = x.t.id;
            return (
              <details key={id || i}>
                <summary>
                  {fd(x.date)} · {x.v == null ? 'Geçersiz' : apFmt(x.v) + ' ' + r.u} ·{' '}
                  {x.protocol.filter(Boolean).join(' / ') || 'Protokol belirtilmemiş'}
                </summary>
                <p>
                  Test günü · Hazır oluş {w?.readiness ?? '—'} · Yorgunluk {w?.fatigue ?? '—'} ·{' '}
                  {[x.t.notes, x.t.obs?.[r.test]].filter(Boolean).join(' · ')}
                </p>
                {id && (
                  <ApForm
                    initial={{
                      protocol: x.protocol[0],
                      version: x.protocol[1],
                      device: x.protocol[2],
                      conditions: x.protocol[3],
                      category: x.category,
                      ...data.sessions?.[id],
                    }}
                    fields={[
                      ['protocol', 'Protokol'],
                      ['version', 'Sürüm'],
                      ['device', 'Cihaz'],
                      ['conditions', 'Koşullar'],
                      ['category', 'Test yaş kategorisi'],
                      ['maturity', 'Olgunlaşma'],
                      ['valid', 'Tüm test oturumu', { yes: 'Kaynak geçerliliği', no: 'Geçersiz' }],
                    ]}
                    save={(d) => update((a) => ({ sessions: { ...a.sessions, [id]: d } }))}
                  />
                )}
              </details>
            );
          })}
      </details>
      <details>
        <summary>Referans dağılımı · N={r.sample.length}</summary>
        <p>
          {stats
            ? Object.entries(stats)
                .map(([k, v]) => k + ' ' + apFmt(v))
                .join(' · ')
            : 'Dağılım için yeterli karşılaştırılabilir kayıt yok.'}
        </p>
        {r.sample.map((x) => (
          <small key={x.athlete}>
            {teams.find((t) => t.id === x.team)?.athletes?.find((a) => a.id === x.athlete)?.name} · {fd(x.date)} ·{' '}
            {x.protocol.filter(Boolean).join(' / ') || 'Antrenör doğrulaması'}
          </small>
        ))}
      </details>
      {r.g === 'cust' && (
        <details>
          <summary>Özel test eşleştirmesi</summary>
          <small>
            Yalnızca aynı test kimliği, birim, yön ve protokolle karşılaştırılır. Aynı kapasite için tek temsilci
            seçin.
          </small>
          <ApForm
            initial={data.definitions?.[r.id]}
            fields={[
              ['unit', 'Birim', 'text', true],
              [
                'direction',
                'Yön',
                {
                  [AP_DESC]: 'Betimleyici',
                  [AP_HI]: 'Yüksek daha iyi',
                  [AP_LO]: 'Düşük daha iyi',
                  [AP_RANGE]: 'Hedef aralığı',
                },
              ],
              ['role', 'Ölçüm', { '': 'Diğer', ...AP_ROLES }],
              [
                'capacity',
                'Kapasite',
                { '': 'Bağımsız', ...Object.fromEntries(AP_CAPS.map((c) => [c.id, c.name])) },
              ],
              ['primary', 'Radar temsilcisi', { no: 'Hayır', yes: 'Evet' }],
            ]}
            validate={(d) =>
              d.primary === 'yes' &&
              (!d.capacity ||
                Object.entries(data.definitions || {}).some(
                  ([id, x]) => id !== r.id && x.capacity === d.capacity && x.primary === 'yes'
                ))
                ? 'Önce geçerli ve tek bir kapasite seçin.'
                : ''
            }
            save={(d) => update((a) => ({ definitions: { ...a.definitions, [r.id]: d } }))}
          />
        </details>
      )}
      <details>
        <summary>Güncellik ve ölçüm güvenilirliği · {r.u}</summary>
        <small>
          Geçerlilik gününü boş bırakırsanız süre sınırı uygulanmaz. MDC girilmezse SEM üzerinden MDC95 hesaplanır.
          Eşikler yalnızca eşleşen protokolde kullanılır.
        </small>
        <ApForm
          key={r.id + r.cur?.key}
          initial={r.cfg}
          fields={['days', 'te', 'cv', 'sem', 'mdc', 'swc', 'confidence']
            .map((k, i) => [
              k,
              ['Geçerlilik (gün)', 'TE', 'CV (%)', 'SEM', 'MDC', 'SWC', 'Güven (%)'][i],
              'number',
            ])
            .concat([
              ['source', 'Kaynak'],
              ['date', 'Hesap tarihi', 'date'],
              ['protocol', 'Protokol'],
            ])}
          validate={(d) =>
            ['days', 'te', 'cv', 'sem', 'mdc', 'swc', 'confidence'].some((k) => d[k] && +d[k] <= 0) ||
            +d.confidence > 100
              ? 'Pozitif değerleri ve güven düzeyini kontrol edin.'
              : (d.sem || d.mdc || d.swc) && (!d.protocol || d.protocol !== r.cur?.protocol[0])
                ? 'Önce test oturumundaki protokolü tanımlayın ve aynı adı girin.'
                : ''
          }
          save={(d) =>
            update((a) => ({
              settings: { ...a.settings, [r.id]: { ...d, unit: r.u || '', key: r.cur?.key || '' } },
            }))
          }
        />
      </details>
    </div>
  );
}
function ApFilters({ f, set, teams, ath }) {
  const patch = (x) => set({ ...f, verified: false, ...x });
  const date = (k, l) => (
    <label>
      {l}
      <input type="date" max={fmt(new Date())} value={f[k]} onChange={(e) => patch({ [k]: e.target.value })} />
    </label>
  );
  return (
    <>
      <div className="apd-tools">
        <ApSelect
          label="Referans grubu"
          options={AP_SCOPES}
          value={f.group}
          onChange={(group) => patch({ group, from: '', to: group === 'past' ? '' : f.end })}
        />
        {date('end', 'Değerlendirme')}
        {date('from', 'Grup başlangıcı')}
        {f.group === 'past' && date('to', 'Geçmiş sezon sonu')}
        <ApSelect
          label="Bireysel karşılaştırma"
          options={AP_BASES}
          value={f.base}
          onChange={(base) => set({ ...f, base })}
        />
        {f.base === 'day' && date('day', 'Tarih')}
        {f.base === 'mean' && (
          <>
            {date('start', 'İlk gün')}
            {date('until', 'Son gün')}
          </>
        )}
      </div>
      {f.group === 'custom' && (
        <details>
          <summary>Kadro seç · {f.members.length}</summary>
          <div className="apd-tools">
            {teams.flatMap((t) =>
              (t.athletes || [])
                .filter((a) => a.id !== ath.id)
                .map((a) => (
                  <label key={t.id + a.id}>
                    <input
                      type="checkbox"
                      checked={f.members.includes(a.id)}
                      onChange={(e) =>
                        patch({
                          members: e.target.checked ? [...f.members, a.id] : f.members.filter((k) => k !== a.id),
                        })
                      }
                    />
                    {t.setup.teamName} · {a.name}
                  </label>
                ))
            )}
          </div>
        </details>
      )}
      <details>
        <summary>Karşılaştırma koşulları ve eksik bilgiler</summary>
        <p>
          Son uygun kayıt, sporcu başına bir kez. Güncel gruba sporcu dahildir. Yaş kategorisi, cinsiyet, mevcut
          olgunlaşma bilgisi ve ölçüm protokolü eşleşmelidir. N &lt; 5 için sıralama yok. 5–9 çok sınırlı, 10–19
          sınırlı. Bunlar yazılım kurallarıdır. Büyük grup temsil gücünü garanti etmez.
        </p>
        <label>
          <input type="checkbox" checked={f.verified} onChange={(e) => patch({ verified: e.target.checked })} />{' '}
          Eksik kayıtların yaş, cinsiyet, protokol, cihaz ve ölçüm koşullarının karşılaştırmaya uygunluğunu
          doğruladım.
        </label>
      </details>
    </>
  );
}
const ApBoundary =
  React.Component &&
  class ApBoundary extends React.Component {
    state = { failed: false };
    static getDerivedStateFromError() {
      return { failed: true };
    }
    render() {
      return this.state.failed ? (
        <div role="alert">
          Atletik değerlendirme açılamadı. Test kayıtlarını kontrol edin.{' '}
          <button className="btn sm" onClick={() => this.setState({ failed: false })}>
            Yeniden dene
          </button>
        </div>
      ) : (
        this.props.children
      );
    }
  };
function AthleticDashboard({ ath, updAth, teams, teamId, setup, customTests, exp, revise }) {
  const now = fmt(new Date()),
    data = ath.athletic || {};
  const [notice, notify] = useState('');
  const update = (fn) => {
    const preview = { ...data, ...fn(data), method: AP_METHOD };
    const docs = smToDocs({ teams: [{ id: teamId, athletes: [{ ...ath, athletic: preview }] }] });
    const doc = docs['teams/' + teamId + '/athletes/' + ath.id];
    if (doc && new Blob([JSON.stringify(doc)]).size > SM_DOC_LIMIT) {
      notify('Profil belge boyutu sınırına yaklaştı. Değişiklik kaydedilmedi.');
      return;
    }
    notify('');
    updAth(ath.id, (current) => {
      const a = current.athletic || {};
      return { athletic: { ...a, ...fn(a), method: AP_METHOD } };
    });
  };
  const [filters, set] = useState({
    group: 'team',
    from: '',
    to: now,
    end: now,
    base: 'prev',
    day: '',
    start: '',
    until: '',
    members: [],
    verified: false,
  });
  // An explicit confirmation applies only to the records present at the time.
  const cohortStamp = useMemo(
    () =>
      teams.flatMap((t) =>
        (t.athletes || []).flatMap((a) => [
          t.id,
          a.id,
          a.tests,
          a.athletic?.sessions,
          a.sex,
          a.dateOfBirth,
          a.ageCategory,
          a.position,
        ])
      ),
    [teams]
  );
  const confirmed =
    filters.stamp?.length === cohortStamp.length && cohortStamp.every((v, i) => v === filters.stamp[i]);
  const end = filters.end <= now ? filters.end : '';
  const f = {
    ...filters,
    verified: !!filters.verified && confirmed,
    end,
    season: setup.seasonStart,
    to: filters.group === 'past' ? filters.to : end,
  };
  const [selected, select] = useState(''),
    [sort, order] = useState('measured'),
    [all, show] = useState(false);
  const target = useRef(null);
  const metrics = useMemo(() => apMetrics(customTests, data.definitions), [customTests, data.definitions]);
  const rows = useMemo(
    () => apBuild(ath, teams, teamId, metrics, f),
    [ath, teams, teamId, metrics, filters, setup.seasonStart]
  );
  const measured = rows.filter((x) => x.cur || x.bad.length);
  const r = rows.find((x) => x.id === selected) || measured.find((x) => x.cap) || rows.find((x) => x.id === 'cmj');
  const pick = (x) => {
    select(x.id);
    requestAnimationFrame(() => target.current?.scrollIntoView({ block: 'start' }));
  };
  const latest = measured
    .filter((x) => x.g !== 'anthro')
    .map((x) => x.cur?.date)
    .filter(Boolean)
    .sort()
    .at(-1);
  const lastPlan = (ath.tests || [])
    .filter((t) => t && apDate(t.date) && t.date <= f.end && Array.isArray(t.battery))
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);
  const battery = expandBattery(lastPlan?.battery);
  const plan = data.plan ?? [...new Set((battery || []).filter((id) => metrics.some((m) => m.test === id)))];
  const done = plan.filter((id) =>
    rows.some(
      (x) =>
        x.test === id &&
        x.usable &&
        (data.plan ? !data.planStart || x.cur.date >= data.planStart : x.cur.t === lastPlan)
    )
  ).length;
  const caps = AP_CAPS.map((c) => {
    const custom = rows.filter((x) => x.g === 'cust' && x.cap?.id === c.id);
    const primary = custom.find((x) => data.definitions[x.id]?.primary === 'yes');
    return {
      ...c,
      metrics: [...c.metrics, ...custom.map((x) => x.id)],
      r: primary || rows.find((x) => x.id === c.metrics[0]),
    };
  });
  const axes = caps.filter((c) => c.r?.p != null),
    strong = axes.filter((c) => c.r.p >= 75),
    weak = axes.filter((c) => c.r.p < 25);
  const active = apDecisions(ath).filter((x) => x.status === 'active');
  const declines = caps.filter((c) => c.r?.usable && apSign(c.r.direction) && c.r.rel.reliable === -1);
  const areas = [...new Set([...weak, ...declines])];
  const rank = (c) =>
    sort === 'measured'
      ? Number(!!c.r?.cur) + Number(c.r?.p != null)
      : sort === 'priority'
        ? 3 -
          Object.keys(AP_LEVELS).indexOf(active.find((a) => a.cap === c.id)?.level || 'low') +
          (active.some((a) => a.cap === c.id) ? 3 : 0)
        : sort === 'change' && !apSign(c.r?.direction)
          ? -Infinity
          : (c.r?.[sort] ?? -Infinity);
  const ordered = sort === 'group' ? caps : [...caps].sort((a, b) => rank(b) - rank(a));
  const { h, w, age } = athProfileBasics(ath);
  const evidence = apEvidence(caps, rows, data.goals || [], f.end);
  const context = {
    revise,
    evidence,
    r,
    rows,
    caps,
    strong,
    weak,
    active,
    data,
    update,
    now,
    plan,
    pick,
    ath,
    exp,
    f,
    teams,
    teamId,
  };
  const summary = (title, value, detail) => (
    <div>
      <small>{title}</small>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
  return (
    <div className="apd">
      {notice && (
        <p className="wide" role="alert">
          {notice}
        </p>
      )}
      <section className="wide">
        <div className="apd-title">
          <strong>
            {[
              setup.teamName,
              ath.ageCategory,
              age != null ? age + ' yaş' : '',
              ath.position,
              h && h.v + ' cm',
              w && w.v + ' kg',
            ]
              .filter(Boolean)
              .join(' · ')}
          </strong>
          <span>
            Son test {latest ? fd(latest) : '—'} · Sonraki {data.next ? fd(data.next) : 'Planlanmadı'}
          </span>
        </div>
        <ApFilters {...{ f, teams, ath }} set={(x) => set({ ...x, stamp: x.verified ? cohortStamp : null })} />
        {(!f.end || f.from > f.to || (f.group === 'past' && (!f.from || !f.to || f.to >= f.end))) && (
          <p role="alert">Geçerli bir dönem seçin. Geçmiş sezon için iki tarihi de girin.</p>
        )}
        {!f.verified && rows.some((x) => x.cur && !x.cur.protocol.every(Boolean) && apSign(x.direction)) && (
          <small className="review">
            Eksik protokol var. Karşılaştırma için oturum bilgilerini tamamlayın veya yukarıdaki koşulları
            doğrulayın.
          </small>
        )}
        <small>
          P yalnızca seçili gruptaki konumu gösterir. Klinik norm veya sakatlık tahmini değildir. Yeşil yüksek,
          kırmızı düşük, gri orta veya eksik, turuncu inceleme, mavi hedef ve bilgi.
        </small>
      </section>
      <div className="apd-four wide">
        {summary(
          'Test kapsamı',
          plan.length ? done + ' / ' + plan.length + ' · %' + apFmt((100 * done) / plan.length) : 'Plan yok',
          plan.length
            ? plan.length - done + ' eksik · ' + (data.plan ? 'Seçili plan' : 'Son batarya')
            : 'Test planı seçin'
        )}
        {[
          ['Güçlü özellikler', strong],
          ['Gelişim alanları', areas],
        ].map(([title, list]) => (
          <div key={title}>
            <small>{title}</small>
            <strong>{axes.length || list.length ? list.length : '—'}</strong>
            <small>
              {list.map((c) => c.name + ' · ' + c.r.tr + ' ' + apPct(c.r.p)).join(' · ') ||
                (!axes.length ? 'Referans bekleniyor' : 'Grup içi')}
            </small>
          </div>
        ))}
        {summary(
          'Aktif öncelikler',
          active.length,
          Object.entries(AP_LEVELS)
            .map(([k, v]) => v + ' ' + active.filter((x) => x.level === k).length)
            .join(' · ')
        )}
      </div>
      <section>
        <h2>Atletik Performans Haritası</h2>
        <ApMap {...{ caps, pick }} />
      </section>
      <section>
        <h2>Atletik Kapasite Özeti</h2>
        <ApSelect
          label="Sırala"
          value={sort}
          onChange={order}
          options={{
            measured: 'Önce ölçülenler',
            group: 'Kategori',
            p: 'Relatif performans',
            change: 'Bireysel değişim',
            priority: 'Öncelik',
          }}
        />
        <div className="apd-scroll">
          <ApBars caps={ordered} pick={pick} />
        </div>
      </section>
      <section className="wide">
        <h2>Atletik Test Sonuçları</h2>
        <label>
          <input type="checkbox" checked={all} onChange={(e) => show(e.target.checked)} /> Tüm metrikler
        </label>
        {!measured.length && <p>Test ve Değerlendirme ekranında henüz ölçüm yok.</p>}
        <div className="apd-scroll">
          <table>
            <thead>
              <tr>
                {['Test', 'Güncel', 'Önceki', 'En iyi', 'Değişim', 'Percentile', 'Durum', 'Test tarihi'].map(
                  (k) => (
                    <th key={k}>{k}</th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {(all ? rows : measured).map((x) => (
                <tr key={x.id} aria-selected={r === x} onClick={() => pick(x)}>
                  <td>
                    <button type="button">{x.tr}</button>
                  </td>
                  <td>{apRaw(x)}</td>
                  <td>{apFmt(x.prev)}</td>
                  <td>{apFmt(x.best)}</td>
                  <td>{apDelta(x)}</td>
                  <td className={apTone(x.p)}>
                    {apPct(x.p)} · N={x.sample.length}
                  </td>
                  <td>
                    {x.p != null ? apClass(x.p) + ' · ' : ''}
                    {x.status}
                  </td>
                  <td>{x.cur ? fd(x.cur.date) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section ref={target}>
        <h2>Bireysel Performans Gelişimi</h2>
        <ApSelect
          label="Test"
          options={Object.fromEntries(rows.map((x) => [x.id, x.tr]))}
          value={r.id}
          onChange={select}
        />
        <ApTrend r={r} goals={data.goals || []} />
        <ApDetail key={r.id} {...context} />
      </section>
      <section>
        <h2>Bireysel Hedef İlerlemesi</h2>
        <ApGoals {...context} />
      </section>
      <ApAnalysis {...context} />
      <ApDecisions {...context} />
      <ApPlan {...context} />
    </div>
  );
}
