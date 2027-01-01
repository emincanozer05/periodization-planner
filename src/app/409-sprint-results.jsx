// Result tables beside the player and the drawing tools under it. All numbers come from SprintMath.steps.
const sprintWhole = (x, unit) => (Number.isFinite(x) ? Math.round(x) + unit : '—');
// Forward and back are written out, a bare minus sign is easy to miss.
const sprintLean = (x) => {
  if (!Number.isFinite(x)) return '—';
  const n = Math.round(x);
  return [Math.abs(n) + '°', n > 0 ? 'öne' : n < 0 ? 'arkaya' : ''];
};
const sprintReach = (x) => {
  if (!Number.isFinite(x)) return '—';
  const n = Math.round(x);
  return [Math.abs(n) + ' cm', n > 0 ? 'önde' : n < 0 ? 'arkada' : ''];
};
const sprintInner = (x) => sprintWhole(x, '°');
// Last column: the positions the measure is taken at, initial contact, mid-stance and toe-off.
const sprintParams = [
  ['trunk', 'Gövde eğim açısı', 'Omuz–kalça doğrusu ile dikey arasındaki açı', sprintLean, [1, 0, 1]],
  ['shin', 'Tibia eğim açısı', 'Diz–ayak bileği doğrusu ile dikey arasındaki açı, dikey 0°', sprintLean, [1, 0, 1]],
  ['hip', 'Kalça açısı', 'Omuz–kalça–diz iç açısı', sprintInner, [1, 0, 1]],
  ['knee', 'Diz açısı', 'Kalça–diz–ayak bileği iç açısı', sprintInner, [1, 1, 1]],
  ['reach', 'Ayak–kalça yatay mesafesi', 'Kalçanın zemindeki izdüşümü ile temas noktası arası', sprintReach, [1, 0, 0]],
];
const sprintPositions = [
  ['IC', 'Initial Contact', 'Ayağın zemine ilk değdiği kare'],
  ['MS', 'Mid-Stance', 'Temas süresinin ortası'],
  ['TO', 'Toe-Off', 'Ayağın zeminden ayrıldığı ilk kare'],
];
const sprintPhaseNames = { first: 'İlk ivmelenme', next: 'İvmelenmenin devamı', max: 'Maksimum sürat' };
const sprintStepTimes = [
  ['contact', 'Temas · ms', 'Yer temas süresi: ilk temastan ayrılmaya', 0],
  ['flight', 'Uçuş · ms', 'Uçuş süresi: ayrılmadan karşı ayağın ilk temasına', 0],
  ['length', 'Adım · m', 'Adım uzunluğu: ardışık iki temas noktası arasındaki yatay mesafe', 2],
];
const sprintMean = (list, key) => {
  const all = list.map((s) => s[key]).filter(Number.isFinite);
  return all.length > 1 ? all.reduce((a, b) => a + b) / all.length : null;
};
// `mark`, `add`, `setMax` and `calibrate` are absent in the archive, `seek` when the video is gone.
// mark and setMax arrive only while the coach corrects by hand, otherwise the tables are for reading.
function SprintResults({ steps, step, pick, at, seek, mark, canMark, add, maxFrom, setMax, calibrate }) {
  const { list } = steps;
  if (!list.length)
    return (
      <section className="sp-res" aria-label="Sprint sonuçları">
        <h4>Sonuçlar</h4>
        <p>Görünür ilk temas bulunamadı.{add && ' Videoda ayağın zemine değdiği kareye gelip adımı ekle.'}</p>
        {add && (
          <div className="sp-line">
            {[0, 1].map((foot) => (
              <button key={foot} onClick={() => add(foot)}>
                {sprintFoot(foot)} temas ekle
              </button>
            ))}
          </div>
        )}
      </section>
    );
  const n = Math.min(step, list.length - 1),
    s = list[n],
    phase = (j) => SprintMath.phase(j, maxFrom),
    mean = sprintStepTimes.map(([key]) => sprintMean(list, key));
  return (
    <section className="sp-res" aria-label="Sprint sonuçları">
      <div className="sp-steps" role="group" aria-label="Adım seç">
        {list.map((x, j) => (
          <button key={j} aria-pressed={j === n} onClick={() => pick(j)}>
            {j + 1} {sprintFoot(x.foot)}
          </button>
        ))}
      </div>
      <h4>
        {n + 1}. adım · {sprintFoot(s.foot)} <small>{sprintPhaseNames[phase(n)]}</small>
      </h4>
      <table className="sp-pos">
        <thead>
          <tr>
            <th scope="col">Parametre</th>
            {sprintPositions.map(([short, name, help], c) => (
              <th key={short} scope="col" title={help} className={at != null && s.t[c] === at ? 'now' : ''}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sprintParams.map(([key, title, help, show, used]) => (
            <tr key={key}>
              <th scope="row" title={help}>
                {title}
              </th>
              {used.map((on, c) => {
                if (!on)
                  return (
                    <td key={c} className="na">
                      Uygulanmaz
                    </td>
                  );
                const text = [show(s[key][c])].flat(),
                  body = (
                    <>
                      {text[0]}
                      {text[1] && <small>{text[1]}</small>}
                    </>
                  );
                return (
                  <td key={c} className="n">
                    {seek && s.t[c] != null ? (
                      <button title="Videoda göster" onClick={() => seek(s.t[c])}>
                        {body}
                      </button>
                    ) : (
                      <span>{body}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        {mark && (
          <tfoot>
            <tr>
              <th scope="row">Ekrandaki kareyi ata</th>
              {sprintPositions.map(([short, name], c) => (
                <td key={short}>
                  <button disabled={!canMark(n, c)} aria-label={'Ekrandaki kare ' + name + ' olsun'} onClick={() => mark(n, c)}>
                    {short}
                  </button>
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
      {s.check && <small>Bu adımda ayak noktaları net değil. Kareleri gözle kontrol et.</small>}
      {setMax && (
        <label className="sp-max">
          <input type="checkbox" checked={maxFrom === n} onChange={() => setMax(maxFrom === n ? null : n)} />
          Maksimum sürat bu adımdan başlıyor
        </label>
      )}
      <h4>Zaman ve mesafe</h4>
      <div className="sp-times">
        <table>
          <thead>
            <tr>
              <th scope="col">Adım</th>
              {sprintStepTimes.map(([key, title, help]) => (
                <th key={key} scope="col" title={help}>
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((x, j) => (
              <React.Fragment key={j}>
                {(!j || phase(j) !== phase(j - 1)) && (
                  <tr className="g">
                    <th colSpan="4" scope="colgroup">
                      {sprintPhaseNames[phase(j)]}
                    </th>
                  </tr>
                )}
                <tr className={j === n ? 'on' : ''}>
                  <th scope="row">
                    {j + 1} {sprintFoot(x.foot)}
                  </th>
                  {sprintStepTimes.map(([key, , , digits]) => (
                    <td key={key}>{sprintNum(x[key], digits)}</td>
                  ))}
                </tr>
              </React.Fragment>
            ))}
          </tbody>
          {mean.some((x) => x != null) && (
            <tfoot>
              <tr>
                <th scope="row">Ortalama</th>
                {sprintStepTimes.map(([key, , , digits], c) => (
                  <td key={key}>{sprintNum(mean[c], digits)}</td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <div className="sp-freq">
        <span>Adım frekansı</span>
        <b>{sprintNum(steps.hz, 2)} Hz</b>
        <small>{steps.n > 0 ? steps.n + ' adım / ' + sprintNum(steps.total, 2) + ' sn' : ''}</small>
        <small>{steps.fps ? Math.round(steps.fps) + ' fps çekim' : ''}</small>
      </div>
      {steps.why && <p role="alert">Süreler hesaplanmadı. {steps.why}.</p>}
      {!steps.scaled && (
        <p className="sp-cal">
          Mesafeler (cm, m) için kalibrasyon {calibrate ? 'gerekli.' : 'yapılmamış.'}
          {calibrate && <button onClick={calibrate}>Kalibre et</button>}
        </p>
      )}
    </section>
  );
}
// Taps needed, and whether the drawing belongs to one frame or to the whole clip.
const sprintTools = {
  angle: { name: 'Açı ölç', taps: ['Birinci kola dokun', 'Açının köşesine dokun', 'İkinci kola dokun'] },
  length: { name: 'Mesafe ölç', taps: ['Başlangıca dokun', 'Bitişe dokun'] },
  v: { name: 'Dikey çizgi', taps: ['Çizginin geçeceği yere dokun'], all: true },
  h: { name: 'Yatay çizgi', taps: ['Çizginin geçeceği yere dokun'], all: true },
  calib: {
    name: 'Kalibre et',
    taps: ['Koşu hattında uzunluğu bilinen mesafenin başına dokun', 'Bu mesafenin sonuna dokun'],
    all: true,
  },
};
const sprintMetres = (px, mpp) =>
  mpp > 0 ? (px * mpp < 1 ? sprintNum(100 * px * mpp, 0) + ' cm' : sprintNum(px * mpp, 2) + ' m') : 'kalibrasyon yok';
// Order in which the joints of one side are placed by hand. Numbers are the left landmarks.
const sprintJoints = [
  [11, 'omuz'],
  [23, 'kalça'],
  [25, 'diz'],
  [27, 'ayak bileği'],
  [29, 'topuk'],
  [31, 'ayak ucu'],
];
function sprintDrawing(ctx, d, w, h, mpp) {
  const size = Math.max(12, Math.min(w / 34, h / 20)),
    [a, b, c] = d.pts,
    path = [];
  if (d.k === 'v') path.push([a[0], 0], [a[0], h]);
  else if (d.k === 'h') path.push([0, a[1]], [w, a[1]]);
  else path.push(...d.pts);
  // Dark casing under the white stroke keeps the line readable on any floor.
  for (const [color, wide] of [['#1e1e1e', 3], ['#ffffff', 1]]) {
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = Math.max(2, w / 420) * wide;
    ctx.beginPath();
    path.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.stroke();
    if (d.k !== 'v' && d.k !== 'h')
      for (const p of d.pts) {
        ctx.beginPath();
        ctx.arc(p[0], p[1], (size / 5) * (wide > 1 ? 1.5 : 1), 0, 7);
        ctx.fill();
      }
  }
  const text =
    d.k === 'angle' && c
      ? sprintNum(SprintMath.inner(a, b, c)) + '°'
      : d.k === 'length' && b
        ? sprintMetres(Math.hypot(a[0] - b[0], a[1] - b[1]), mpp)
        : d.k === 'calib' && d.m
          ? sprintNum(d.m, 2) + ' m'
          : '';
  if (!text) return;
  ctx.font = 'bold ' + size + 'px sans-serif';
  ctx.textBaseline = 'middle';
  const at = d.k === 'angle' ? b : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
    wide = ctx.measureText(text).width + size,
    x = Math.max(0, Math.min(w - wide, at[0] + size * 0.6)),
    y = Math.max(size, Math.min(h - size, at[1] - size));
  ctx.fillStyle = '#0b1626e6';
  ctx.fillRect(x, y - size * 0.8, wide, size * 1.6);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x + size / 2, y);
}
// Known length between two taps, typed in. The field starts empty, a guess here would scale every distance.
function SprintCalibration({ distance, save, cancel }) {
  const [text, setText] = useState(''),
    m = SprintRules.num(text);
  return (
    <form
      className="sp-line sp-calform"
      onSubmit={(e) => {
        e.preventDefault();
        if (m > 0) save(m);
      }}
    >
      <label>
        İşaretlediğin iki nokta arası kaç metre?
        <input autoFocus inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {[...new Set([1, distance])].filter((x) => x > 0).map((x) => (
        <button key={x} type="button" onClick={() => save(x)}>
          {String(x).replace('.', ',')} m
        </button>
      ))}
      <button className="sp-main" disabled={!(m > 0)}>
        Kaydet
      </button>
      <button type="button" onClick={cancel}>
        Vazgeç
      </button>
    </form>
  );
}
// Two archived sprints, the same step of each side by side.
function SprintCompare({ open, n, count, pick }) {
  const pair = open.map(({ v }) => v.report.steps),
    at = pair.map((s) => s.list[n]);
  const row = (title, [x, y], show, digits, unit) => ({
    title,
    x: [show(x)].flat().join(' '),
    y: [show(y)].flat().join(' '),
    // The difference of the numbers as shown, so 116° and 116° never differ by 1°.
    d: x != null && y != null ? sprintNum(Math.abs(+x.toFixed(digits) - +y.toFixed(digits)), digits) + unit : '—',
  });
  const rows = [
    ...sprintParams.flatMap(([key, title, , show, used]) =>
      used.flatMap((on, c) =>
        on ? [row(title + ' · ' + sprintPositions[c][0], at.map((s) => s[key][c]), show, 0, key === 'reach' ? ' cm' : '°')] : [],
      ),
    ),
    ...sprintStepTimes.map(([key, title, , digits]) => row(title, at.map((s) => s[key]), (x) => sprintNum(x, digits), digits, '')),
    row('Adım frekansı · Hz, bütün adımlar', pair.map((s) => s.hz), (x) => sprintNum(x, 2), 2, ''),
  ].filter((r) => r.x !== '—' || r.y !== '—');
  return (
    <>
      <div className="sp-steps" role="group" aria-label="Karşılaştırılan adım">
        {Array.from({ length: count }, (_, j) => (
          <button key={j} aria-pressed={j === n} onClick={() => pick(j)}>
            {j + 1}. adım
          </button>
        ))}
      </div>
      {at[0].foot !== at[1].foot && <p>Bu adım iki kayıtta farklı ayakla atılmış.</p>}
      <div className="sp-scroll">
        <table>
          <thead>
            <tr>
              <th>Ölçüm</th>
              {at.map((s, i) => (
                <th key={i}>
                  {open[i].data.date} · {sprintFoot(s.foot)}
                </th>
              ))}
              <th>Mutlak fark</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.title}>
                <td>{r.title}</td>
                <td>{r.x}</td>
                <td>{r.y}</td>
                <td>{r.d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
