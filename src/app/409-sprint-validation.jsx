// Only independent, pre-marked trials count. Corrections made after viewing
// predictions are still saved, but cannot serve as the reference.
const sprintMoment = (i) => Math.floor(i / 2) + 1 + (i % 2 ? '. kalkış' : '. basış');

// Which of the marked videos go into the number file. Only those whose raw joints are on this device can.
function SprintNumberFile({ marked }) {
  const [here, setHere] = useState(null);
  const [left, setLeft] = useState([]);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    SprintDrafts.list('trial').then((heads) => setHere(heads.map((h) => h.id)), () => setHere([]));
  }, []);
  const ready = (v) => v.ids.some((id) => here?.includes(id));
  const chosen = marked.filter((v) => ready(v) && !left.includes(v.key));
  const download = async () => {
    setProblem('');
    setBusy(true);
    try {
      const list = [];
      for (const v of chosen) {
        let stored = null;
        for (const id of v.ids.filter((x) => here.includes(x))) {
          stored = (await SprintDrafts.load(id)).clips['video.raw'];
          if (stored?.key.join() === v.key) break;
          stored = null;
        }
        if (!stored) throw Error(v.label + ': ham veri okunamadı. Bu videonun işaretini kaldırıp tekrar dene.');
        list.push(SprintNumbers.pack(v, stored));
      }
      const url = URL.createObjectURL(new Blob([SprintNumbers.file(list)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sprint-sayi-dosyasi.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      setProblem(e.message);
    }
    setBusy(false);
  };
  return (
    <details className="sa-numbers">
      <summary>Sayı dosyası</summary>
      <p>
        Yalnız iskelet konumları ve görünürlükleri (karedeki en çok 3 kişi, adsız), kare zamanları, çekim hızı,
        görüntü boyutu ve kör işaretlerin yazılır. Video, görüntü, sporcu adı ve dosya adı yazılmaz.
      </p>
      {!marked.length && <p>Henüz kör işaretlenmiş video yok. Önce Referans ekle.</p>}
      {here && marked.map((v) => (
        <label key={v.key}>
          <input
            type="checkbox"
            disabled={!ready(v)}
            checked={chosen.includes(v)}
            onChange={() => setLeft(left.includes(v.key) ? left.filter((k) => k !== v.key) : [...left, v.key])}
          />
          <span>
            {v.label}
            {v.blind.length > 1 && ' · ' + v.blind.length + ' kez işaretlendi'}
            {!ready(v) && ' · Ham veri bu cihazda yok, Referans ekle ile yeniden işaretle'}
          </span>
        </label>
      ))}
      {marked.length > 0 && (
        <button disabled={!chosen.length || busy} onClick={download}>
          {busy ? 'Hazırlanıyor…' : 'Dosyayı indir · ' + chosen.length + ' video'}
        </button>
      )}
      {problem && <p role="alert">{problem}</p>}
    </details>
  );
}

function SprintValidation({ stats, marked, back, add }) {
  return (
    <section className="sprint-panel sp-accel">
      <SprintBack title="Model doğrulaması" back={back}>
        {add && (
          <button className="sp-main" onClick={add}>
            Referans ekle
          </button>
        )}
      </SprintBack>
      <div className="sp-stats">
        <div>
          Takım · 240 fps<strong>{stats.videos} / 15 video</strong>
        </div>
        <div>
          ±2 kare içinde<strong>{stats.total.rate == null ? '—' : '%' + sprintNum(stats.total.rate)}</strong>
        </div>
        <div>
          Hedef · en az %90<strong>{stats.passed ? 'Hedef sağlandı' : 'Kare onayı gerekli'}</strong>
        </div>
      </div>
      <div className="sp-scroll">
        <table aria-label="Doğrulama hataları">
          <thead>
            <tr>
              <th>Olay</th>
              <th>Eşleşen</th>
              <th>Ort. fark</th>
              <th>Mutlak hata</th>
              <th>±2 kare</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['Basış', stats.td],
              ['Kalkış', stats.to],
              ['Tümü', stats.total],
            ].map(([label, s]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>
                  {s.paired} / {s.n}
                </td>
                <td>{sprintNum(s.bias, 2)}</td>
                <td>{sprintNum(s.mae, 2)}</td>
                <td>{s.rate == null ? '—' : '%' + sprintNum(s.rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Fark, otomatik karenin elle işaretlenen kareden kaç kare sonra (+) veya önce (−) geldiğini gösterir.
        İki hata ortalaması eşleşen olaylardan hesaplanır. Eksik ve yanlış ayaklı olaylar başarı oranını
        düşürür.
      </p>
      {stats.rows.map(({ label, reference, auto, diffs }, n) => (
        <details key={n}>
          <summary>{label}</summary>
          {reference.foot !== auto.foot && (
            <p>İlk basan ayak eşleşmedi. Bu denemenin olayları başarısız sayıldı.</p>
          )}
          <div className="sp-scroll">
            <table aria-label="Referans ve model kareleri">
              <thead>
                <tr>
                  <th>Olay</th>
                  <th>Elle</th>
                  <th>Model</th>
                  <th>Fark</th>
                  <th>±2 kare</th>
                </tr>
              </thead>
              <tbody>
                {diffs.map((d, i) => (
                  <tr key={i}>
                    <th>
                      {sprintMoment(i)}
                    </th>
                    <td>{reference.marks[i] + 1}</td>
                    <td>{auto.marks[i] == null ? '—' : auto.marks[i] + 1}</td>
                    <td>{d == null ? '—' : d > 0 ? '+' + d : d}</td>
                    <td>{d != null && Math.abs(d) <= 2 ? '✓' : '✕'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}
      <SprintNumberFile marked={marked} />
      <small>
        Referans eklerken 240 fps videoda beş basış ve dört kalkış karesini model önerilerini görmeden
        işaretlersin, sonra analizi çalıştırıp denemeyi kaydedersin.
        Aynı dosya bir kez sayılır. İkinci kez işaretlemek için ayrı bir deneme olarak kaydet. Yalnız dokuz olaylı kör kayıtlar sayılır. Sonradan yapılan düzeltmeler
        hesaba girmez. Hedef en az 15 ayrı videoda olayların en az %90’ının ±2 kare içinde kalmasıdır.
      </small>
    </section>
  );
}

// `zoom` is the scale already set on the canvas, lines keep their thickness on screen.
function sprintDrawPose(canvas, frame, zoom = 1) {
  if (!frame?.p?.length || frame.multi || frame.swap) return;
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.lineWidth = Math.max(2, canvas.width / 350) / zoom;
  ctx.lineCap = 'round';
  ctx.shadowBlur = 3;
  ctx.shadowColor = '#000';
  const visible = (p) => p && p[2] >= 0.4;
  for (const side of [0, 1]) {
    ctx.fillStyle = ctx.strokeStyle = side ? '#65e4fc' : '#ffce77';
    const at = (n) => frame.p[n + side];
    for (const [a, b] of [
      [11, 13],
      [13, 15],
      [11, 23],
      [23, 25],
      [25, 27],
      [27, 29],
      [29, 31],
      [27, 31],
    ]) {
      const p = at(a),
        q = at(b);
      if (!visible(p) || !visible(q)) continue;
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(q[0], q[1]);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(q[0], q[1], ctx.lineWidth * 1.4, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  ctx.restore();
}

// Open rings around the joints that can be moved, so the body under them stays visible.
function sprintDrawHandles(ctx, frame, joints, held, size) {
  ctx.save();
  for (const k of joints) {
    const p = frame?.p?.[k];
    if (!SprintGeometry.valid(p)) continue;
    for (const [width, color] of [
      [0.5, '#000b'],
      [k === held ? 0.3 : 0.2, k % 2 ? '#ffce77' : '#65e4fc'],
    ]) {
      ctx.beginPath();
      ctx.arc(p[0], p[1], k === held ? size * 1.3 : size, 0, 2 * Math.PI);
      ctx.lineWidth = size * width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }
  ctx.restore();
}
const sprintJoint = (k) => sprintFoot(1 - (k % 2)) + ' ' + sprintJoints.find(([n]) => n === k - 1 + (k % 2))[1];

// What one marked moment contributes to the card: [name, value as text].
function sprintReadings(g, n) {
  const step = g?.steps[Math.min(3, Math.floor(n / 2))];
  if (!step) return [];
  const list =
    n === 8
      ? [['length', '4. adım']]
      : n % 2
        ? [['trunkTO', 'Gövde'], ['extension', 'Kalça'], ['kneeTO', 'Diz'], ['spread', 'Uyluk açıklığı']]
        : [['trunk', 'Gövde'], ['shin', 'Kaval'], ['knee', 'Diz'], g.points.length > 0 && ['landing', 'Basış / bacak']];
  return list
    .filter(Boolean)
    .map(([k, name]) => [
      name,
      k === 'length' ? sprintNum(step[k], 2) + ' m' : k === 'landing' ? sprintNum(step[k], 2) : sprintDegrees(step[k]),
    ]);
}

// Header of every sub-screen: back on the left, its one action on the right.
function SprintBack({ title, back, disabled, children }) {
  return (
    <div className="sa-title sa-sub">
      <button className="sa-back" aria-label="Sprint analizine dön" title="Geri" disabled={disabled} onClick={back}>
        ←
      </button>
      <h3>{title}</h3>
      <div className="sa-actions">{children}</div>
    </div>
  );
}

function SprintPredictions({ run }) {
  const auto = run.auto;
  return (
    <details>
      <summary>İşaretli kareler</summary>
      {auto && <small>Modelin bulduğu ilk ayak · {auto.foot == null ? '—' : sprintFoot(auto.foot)}</small>}
      <div className="sp-scroll">
        <table>
          <thead>
            <tr>
              <th>Olay</th>
              <th>Onaylı</th>
              {auto && <th>Otomatik</th>}
              {auto && <th>Güven</th>}
            </tr>
          </thead>
          <tbody>
            {run.marks.map((m, i) => {
              const a = auto?.marks[i],
                s = auto?.scores[i];
              if (m == null && a == null) return null;
              return (
                <tr key={i}>
                  <th>
                    {sprintMoment(i)}
                  </th>
                  <td>{m == null ? '—' : m + 1}</td>
                  {auto && <td>{a == null ? '—' : a + 1}</td>}
                  {auto && <td>{s == null ? '—' : s + ' / 100'}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// `bare` leaves out the heading where the section around it already has one.
function SprintAngles({ run, bare }) {
  const g = run.geometry;
  if (!g) return null;
  const moved = run.marks.map((m, n) => g.fixes?.some((x, i) => i % 4 === 0 && x === m) && sprintMoment(n)).filter(Boolean);
  const rows = [
    ['trunk', 'Gövde, basışta'],
    ['trunkTO', 'Gövde, kalkışta'],
    ['shin', 'Kaval, basışta'],
    ['extension', 'Kalça, kalkışta'],
    ['knee', 'Diz, basışta'],
    ['kneeTO', 'Diz, kalkışta'],
    ['spread', 'Uyluk açıklığı, kalkışta'],
    ...(run.fps >= 120 && g.points.length
      ? [
          ['length', 'Adım (m)'],
          ['ratio', 'Adım / bacak'],
          ['landing', 'Basış mesafesi / bacak'],
        ]
      : []),
  ];
  return (
    <>
      {!bare && <h4>Vücut açıları · {g.dir > 0 ? 'Soldan sağa →' : '← Sağdan sola'}</h4>}
      {run.fps < 120 ? (
        !bare && <p>120 fps altında yalnız açılar · Düşük güven</p>
      ) : (
        !g.points.length && <p>Bant işaretlenmedi. Adım uzunluğu ve basış mesafesi hesaplanmadı.</p>
      )}
      <div className="sp-scroll">
        <table className="sa-angles" aria-label="Vücut açıları">
          <thead>
            <tr>
              <th>Adım</th>
              {[0, 1, 2, 3].map((i) => (
                <th key={i}>
                  {i + 1} <small>{sprintFoot((run.foot + i) % 2)}</small>
                </th>
              ))}
              <th>Ort.</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([k, label]) => (
              <tr key={k}>
                <th scope="row">{label}</th>
                {[...g.steps, g.mean].map((s, i) => (
                  <td key={i}>
                    {['length', 'ratio', 'landing'].includes(k) ? sprintNum(s[k], 2) : sprintDegrees(s[k])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small>
        Öne eğim ve kalçanın önüne basış pozitiftir. Kalça ortası, kütle merkezinin yaklaşık göstergesidir.
        Görünmeyen noktalar boş kalır.
      </small>
      {moved.length > 0 && <small>Noktaları elle düzeltilen anlar: {moved.join(', ')}.</small>}
    </>
  );
}
