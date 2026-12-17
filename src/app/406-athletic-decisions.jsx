const AP_STATUS = {
  active: 'Aktif',
  pause: 'Askıya alındı',
  done: 'Tamamlandı',
  review: 'Yeniden değerlendirme gerekli',
  archive: 'Arşivlendi',
};
function apCapName(id) {
  return AP_CAPS.find((c) => c.id === id)?.name || atpT(ATP_QUALITIES.find((x) => x.id === id)?.en || id);
}
function ApDecisions({ ath, data, update, active, rows, caps, evidence, pick, now, exp, revise, f }) {
  const [group, setGroup] = useState(''),
    [search, find] = useState(''),
    [draft, edit] = useState(null);
  const items = apDecisions(ath);
  const visible = caps.filter(
    (c) =>
      (!group || c.group === group) &&
      c.name.toLocaleLowerCase('tr').includes(search.trim().toLocaleLowerCase('tr'))
  );
  const signals = evidence.signals.filter(
    (s) => !(data.rejected || []).includes(s.key) && !items.some((x) => x.signal === s.key)
  );
  const current =
    ath.injuries
      ?.filter((i) => !i.actualReturn && i.status !== 'Recovered')
      .map((i) => i.restrictions || i.location)
      .filter(Boolean) || [];
  const editor = (x) => {
    const c = caps.find((y) => y.id === x.cap),
      r = rows.find((m) => m.id === x.metric) || c?.r;
    return (
      <div key={x.cap}>
        <strong>
          {apCapName(x.cap)} · {x.source}
        </strong>
        <small>
          {r?.tr} {apRaw(r)} · {apPct(r?.p)} · {r?.status || 'Ölçüm yok'}
        </small>
        <ApForm
          initial={{ begin: now, metric: r?.id, ...x }}
          submit="Kararı kaydet"
          fields={[
            ['level', 'Öncelik', AP_LEVELS],
            ['status', 'Durum', AP_STATUS],
            ['metric', 'İlgili test', { '': 'Seçilmedi', ...Object.fromEntries(rows.map((t) => [t.id, t.tr])) }],
            ['reason', 'Gerekçe'],
            ['goal', 'Hedef'],
            ['begin', 'Başlangıç', 'date', true],
            ['period', 'Gelişim periyodu'],
            ['review', 'Yeniden değerlendirme', 'date'],
            ['limits', 'Kısıtlamalar'],
            ['note', 'Not'],
            ['coach', 'Sorumlu antrenör'],
          ]}
          validate={(d) =>
            d.review && d.review < d.begin
              ? 'Tarih sırasını kontrol edin.'
              : d.status === 'active' &&
                  d.level === 'high' &&
                  active.filter((a) => a.cap !== x.cap && a.level === 'high').length >= ATP_HIGH_MAX
                ? 'Birincil öncelik sınırı ' + ATP_HIGH_MAX + '. Önce mevcut bir kararı düzenleyin.'
                : ''
          }
          save={(d, form) => {
            const test = rows.find((y) => y.id === d.metric);
            revise([
              {
                ...x,
                ...d,
                approved: now,
                testDate: test?.cur?.date || '',
                testValue: test?.v ?? null,
                percentile: test?.p ?? null,
                scope: AP_SCOPES[f.group],
              },
            ]);
            edit(null);
            const panel = form.closest('details');
            if (panel) panel.open = false;
          }}
        />
      </div>
    );
  };
  return (
    <section>
      <h2>Atletik Gelişim Öncelikleri</h2>
      <small>Yalnızca kaydedilen aktif kararlar planlamaya girer. Birincil sınırı {ATP_HIGH_MAX}.</small>
      <details open={signals.length > 0}>
        <summary>Sistem önerileri · {signals.length}</summary>
        {signals.length === 0 && <p>Yeni öneri yok. Eksik veriler için test planını inceleyin.</p>}
        {signals.map(({ c, r, why, key }) => (
          <div key={key}>
            <strong>{c.name}</strong>
            <p>
              {why} · {r.tr} {apRaw(r)} · {apPct(r.p)} · {r.status}
            </p>
            <small>
              {(data.goals || [])
                .filter((g) => g.metric === r.id)
                .map((g) => g.name + ' ' + g.target + ' ' + r.u)
                .join(' · ')}{' '}
              {current.length ? 'Kısıtlamaları inceleyin · ' + current.join(', ') : ''}
            </small>
            <small>
              Dolaylı gösterge · {AP_SCOPES[f.group]} · Test {r.cur.date} · Öneri {now}
            </small>
            <div className="apd-tools">
              <button
                type="button"
                className="btn sm"
                onClick={() =>
                  edit({
                    ...items.find((x) => x.cap === c.id),
                    cap: c.id,
                    status: 'active',
                    reason: why,
                    signal: key,
                    source: 'Sistem önerisi + antrenör onayı',
                  })
                }
              >
                {active.some((x) => x.cap === c.id) ? 'Güncellemeyi değerlendir' : 'Ekle'}
              </button>
              <button
                className="btn sec sm"
                onClick={() => update((a) => ({ rejected: [...(a.rejected || []), key] }))}
              >
                Reddet
              </button>
              <button className="btn sec sm" onClick={() => pick(r)}>
                İncele
              </button>
            </div>
          </div>
        ))}
      </details>
      <details>
        <summary>Karar bağlamı · Maruziyet, hedefler ve kısıtlamalar</summary>
        <p>
          {exp.end} · Son 7 gün {exp.sessions.d7} egzersiz seansı · 28 gün {exp.sessions.d28}
        </p>
        <p>
          {current.join(' · ') || 'Kayıtlı sakatlık kısıtı yok'} · {ath.devPriorities || 'Antrenör notu yok'}
        </p>
        {(data.goals || []).map((g) => (
          <small key={g.id}>
            {g.name} · {g.target} · {AP_GOAL_STATUS[g.status]}
          </small>
        ))}
      </details>
      <details>
        <summary>Antrenör seçimi · {caps.length} kapasite</summary>
        <div className="apd-tools">
          <ApSelect
            label="Kategori"
            options={{ '': 'Tümü', ...Object.fromEntries(AP_GROUPS.map((g) => [g, g])) }}
            value={group}
            onChange={setGroup}
          />
          <label>
            Ara
            <input type="search" value={search} onChange={(e) => find(e.target.value)} />
          </label>
        </div>
        <div className="apd-choices">
          {visible.map((c) => (
            <button
              type="button"
              key={c.id}
              aria-pressed={active.some((x) => x.cap === c.id)}
              onClick={() => edit(items.find((x) => x.cap === c.id) || { cap: c.id, source: 'Antrenör' })}
            >
              {c.name}
            </button>
          ))}
        </div>
      </details>
      {draft && (
        <div className="apd-detail" key={draft.cap + draft.source}>
          {editor(draft)}
          <button className="btn sec sm" onClick={() => edit(null)}>
            Vazgeç
          </button>
        </div>
      )}
      {items
        .slice()
        .sort(
          (a, b) =>
            Number(b.status === 'active') - Number(a.status === 'active') ||
            Object.keys(AP_LEVELS).indexOf(a.level) - Object.keys(AP_LEVELS).indexOf(b.level)
        )
        .map((x) => {
          const test = rows.find((y) => y.id === x.metric);
          return (
            <details key={x.cap + JSON.stringify(x)}>
              <summary>
                {apCapName(x.cap)} · {AP_LEVELS[x.level]} · {AP_STATUS[x.status]}
                {x.status === 'active' &&
                  ((x.review && x.review <= now) ||
                    (test?.cur && (test.cur.date > x.testDate || test.v !== x.testValue))) && (
                    <small className="review">Kararı yeniden inceleyin</small>
                  )}
              </summary>
              {editor(x)}
            </details>
          );
        })}
      <details>
        <summary>Karar geçmişi · {data.history?.length || 0}</summary>
        {data.history?.map((x, i) => (
          <details key={i}>
            <summary>
              {x.revised} · {apCapName(x.cap)} · {AP_LEVELS[x.level || x.legacy?.priority]} ·{' '}
              {AP_STATUS[x.status] || 'Önceki kayıt'}
            </summary>
            <p>
              {[
                x.source,
                x.reason,
                x.goal,
                x.begin,
                x.period,
                x.review,
                x.limits,
                x.note,
                x.coach,
                x.testDate,
                x.testValue,
                apPct(x.percentile),
              ]
                .filter((v) => v != null && v !== '')
                .join(' · ')}
            </p>
          </details>
        ))}
      </details>
    </section>
  );
}
