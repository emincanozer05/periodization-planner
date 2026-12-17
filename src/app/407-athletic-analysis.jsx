function ApAnalysis({ rows, strong, weak, evidence, f, pick, ath }) {
  const { missing, pairs } = evidence;
  const changes = rows.filter((r) => r.usable && r.change != null && r.cap);
  const entry = (r) => (
    <button type="button" key={r.id} className="apd-line" onClick={() => pick(r)}>
      {r.cap.name} · {r.tr} {apRaw(r)} · {apPct(r.p)} · N={r.sample.length} · {apDelta(r)}
      <small>
        {fd(r.cur.date)} · {r.status} ·{' '}
        {r.rel.reliable == null
          ? 'Değişim belirsiz'
          : r.rel.reliable === 0
            ? 'MDC içinde'
            : !apSign(r.direction)
              ? 'MDC aşıldı'
              : r.rel.reliable < 0
                ? 'Güvenilir gerileme'
                : 'Güvenilir gelişim'}
      </small>
    </button>
  );
  const low = [
    ...new Set([...weak.map((c) => c.r), ...changes.filter((r) => apSign(r.direction) && r.rel.reliable === -1)]),
  ];
  const group = (title, items, source) => (
    <details>
      <summary>
        {title} · {items.length}
      </summary>
      <small>{items.length ? source : 'Yeterli bulgu yok'}</small>
      {items.map(entry)}
    </details>
  );
  const sessions = atpSessions(ath, null, f.end);
  return (
    <section>
      <h2>Otomatik Atletik Analiz</h2>
      <small>
        {AP_SCOPES[f.group]} · {f.end} · Test sonucu ölçümü, kapasite için dolaylı göstergedir.
      </small>
      {group(
        'Güçlü özellikler',
        strong.map((c) => c.r),
        'Dolaylı gösterge · P75 ve üzeri'
      )}
      {group('Potansiyel gelişim alanları', low, 'Dolaylı gösterge · P25 altı veya MDC üzerinde gerileme')}
      <details>
        <summary>Testler arası ilişkiler · {pairs.length}</summary>
        <small>
          Aynı oturumdaki göstergeler. ΔP, yüzdelik sıralamalar arasındaki farktır. Nedensellik ya da tanı
          göstermez.
        </small>
        {pairs.map(({ x, y, gap }) => (
          <p key={x.id + y.id}>
            {fd(x.cur.date)} · {x.tr} {apRaw(x)} / {y.tr} {apRaw(y)} · ΔP {apFmt(gap)}
          </p>
        ))}
        {changes
          .filter((r) => r.s.length > 1)
          .map((r) => (
            <small key={r.id}>
              {r.tr} · Son iki test arasında{' '}
              {sessions.filter((x) => x.date > r.s.at(-2).date && x.date < r.cur.date).length} kayıtlı egzersiz
              seansı · Δ {apDelta({ ...r, change: apChange(r.v, r.prev, r.direction) })}
            </small>
          ))}
      </details>
      {group(
        'Bireysel değişimler',
        changes,
        'Doğrudan ölçüm veya test modülünün hesapladığı metrik · ' + AP_BASES[f.base]
      )}
      <details>
        <summary>Eksik değerlendirmeler · {missing.length}</summary>
        <p>Yetersiz veri · {missing.map((x) => x.c.name).join(', ') || 'Eksik yok'}</p>
      </details>
    </section>
  );
}
function ApPlan({ rows, plan, data, update, evidence, now, f, teamId, ath, teams }) {
  const tests = [
    ...new Map(rows.map((r) => [r.test, r.id.startsWith('ct_') ? r.tr : TEST_CAT_LABEL(r.test)])).entries(),
  ];
  const snapshot = () => {
    // Store only subject results and aggregate distributions. Never copy another team's roster into an athlete document.
    const item = {
      id: uid(),
      created: new Date().toISOString(),
      method: AP_METHOD,
      scope: AP_SCOPES[f.group],
      from: f.from,
      to: f.to,
      asOf: f.end,
      verified: f.verified,
      baseline: AP_BASES[f.base],
      results: rows
        .filter((r) => r.cur)
        .map((r) => ({
          id: r.id,
          label: r.tr,
          test: r.test,
          record: r.cur.t.id || '',
          date: r.cur.date,
          v: r.v,
          u: r.u || '',
          protocol: r.cur.key,
          n: r.sample.length,
          p: r.p,
          stats: apStats(r.sample.map((x) => x.v)),
          change: r.change,
          base: r.base ?? null,
          direction: r.direction,
          mdc: r.rel.mdc,
          status: r.status,
        })),
    };
    update((a) => ({ reports: [item, ...(a.reports || [])] }));
  };
  return (
    <section className="wide">
      <h2>Eksik Değerlendirmeler ve Sonraki Test Planı</h2>
      <details>
        <summary>Test planını düzenle · {data.next ? fd(data.next) : 'Tarih seçilmedi'}</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            update(() => ({ plan: d.getAll('test'), next: d.get('next'), planStart: d.get('start') }));
            e.currentTarget.closest('details').open = false;
          }}
        >
          <div className="apd-tools">
            <label>
              Kapsam başlangıcı
              <input type="date" name="start" defaultValue={data.planStart} />
            </label>
            <label>
              Sonraki değerlendirme
              <input type="date" name="next" defaultValue={data.next} />
            </label>
          </div>
          <div className="apd-choices">
            {tests.map(([id, label]) => (
              <label key={id}>
                <input type="checkbox" name="test" value={id} defaultChecked={plan.includes(id)} />
                {label}
              </label>
            ))}
          </div>
          <button className="btn sm">Planı kaydet</button>
        </form>
      </details>
      <details>
        <summary>Ölçüm veya referans bekleyenler · {evidence.missing.length}</summary>
        {evidence.missing.map(({ c, status, other }) => (
          <p key={c.id}>
            {c.name} · {status} ·{' '}
            {c.r?.usable ? 'Karşılaştırma koşullarını incele' : c.r?.tr || c.name + ' değerlendirmesi seç'}{' '}
            {other.map((x) => ' · ' + x.tr + ' ' + apRaw(x))}
          </p>
        ))}
      </details>
      <details>
        <summary>Değerlendirme geçmişi · {data.reports?.length || 0}</summary>
        <p>
          Canlı görünüm yeni kayıtlarla değişir. Kaydedilen dağılımlar ve sonuçlar sabit kalır. Katılımcılar
          yalnızca canlı test ayrıntılarında görünür.
        </p>
        <details>
          <summary>Canlı referans kayıtları</summary>
          <p>
            Dosya, erişiminiz olan sporcuların kimliklerini ve ölçümlerini içerir. Yalnızca yetkili cihazda
            saklayın.
          </p>
          <button
            type="button"
            className="btn sec sm"
            disabled={!rows.some((r) => r.sample.length)}
            onClick={() => apDownloadReference({ rows, f, teams, teamId, ath })}
          >
            Kaynakları indir · JSON
          </button>
        </details>
        <button type="button" className="btn sm" disabled={!rows.some((r) => r.cur)} onClick={snapshot}>
          Değerlendirmeyi kaydet
        </button>
        {data.reports?.map((x) => (
          <details key={x.id}>
            <summary>
              {x.asOf} · {x.scope} · v{x.method} · {x.created.slice(0, 16)}
            </summary>
            <p>
              {x.from || 'Tümü'} — {x.to} · {x.verified ? 'Antrenör doğrulaması' : 'Kayıt eşleşmesi'}
            </p>
            {x.results.map((t) => (
              <details key={t.id}>
                <summary>
                  {t.label} · {t.date} · {apFmt(t.v)} {t.u} · {apPct(t.p)} · N={t.n}
                </summary>
                <small>
                  {x.baseline} {apFmt(t.base)} · Δ {apDelta(t)} · MDC {apFmt(t.mdc)} · {t.protocol} · {t.status} ·{' '}
                  {Object.entries(t.stats || {})
                    .map(([k, v]) => k + ' ' + apFmt(v))
                    .join(' · ')}
                </small>
              </details>
            ))}
          </details>
        ))}
      </details>
    </section>
  );
}

// Audit file is downloaded only on demand, never written into another team's scope.
function apDownloadReference({ rows, f, teams, teamId, ath }) {
  const measurements = rows.flatMap((r) =>
    r.sample
      .map((x) => {
        const team = teams.find((t) => t.id === x.team),
          a = team?.athletes?.find((y) => y.id === x.athlete);
        if (!a) return null;
        const [protocol, version, device, conditions] = x.protocol;
        return {
          team: x.team,
          athlete: x.athlete,
          category: x.category,
          ageAtTest: x.age,
          sex: x.sex,
          maturity: x.maturity,
          position: a.position,
          trainingAge: a.trainingAge,
          height: x.t.height,
          weight: x.t.weight,
          record: x.t.id,
          test: r.test,
          metric: r.id,
          value: x.v,
          unit: r.u,
          direction: r.direction,
          protocol,
          version,
          device,
          conditions,
          date: x.date,
          valid: x.valid,
          season: x.t.season || x.t.period || team.setup?.seasonStart,
        };
      })
      .filter(Boolean)
  );
  const file = {
    created: new Date().toISOString(),
    method: AP_METHOD,
    subject: ath.id,
    teamId,
    group: f.group,
    from: f.from,
    to: f.to,
    asOf: f.end,
    verified: f.verified,
    measurements,
  };
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
  link.download = 'coachos-referans-' + f.end + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
