// Only independent, pre-marked trials count. Corrections made after viewing
// predictions are still saved, but cannot serve as the reference.
function SprintValidation({ stats, back }) {
  return (
    <section className="sprint-panel sp-accel">
      <div className="sp-line">
        <h3>TD / TO doğrulaması</h3>
        <button onClick={back}>Denemelere dön</button>
      </div>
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
        Fark, otomatik karenin elle işaretlenen kareden kaç kare sonra (+) veya önce (−) geldiğini gösterir. İki
        hata ortalaması eşleşen olaylardan hesaplanır. Eksik ve yanlış ayaklı olaylar başarı oranını düşürür.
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
                      {Math.floor(i / 2) + 1}. {i % 2 ? 'TO' : 'TD'}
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
      <h4>Yeni referans ekle</h4>
      <p>
        Yeni denemede 240 fps çekim hızını onayla. Bağımsız doğrulamayı seç, model önerilerini görmeden ilk dört
        adımın sekiz karesini işaretle ve kontrol et. Analizi çalıştırıp denemeyi kaydet.
      </p>
      <small>
        Aynı dosya bir kez sayılır. Beşinci basış ve sonradan yapılan düzeltmeler doğrulamaya girmez. Hedef en az
        15 ayrı videoda olayların en az %90’ının ±2 kare içinde kalmasıdır.
      </small>
    </section>
  );
}

function sprintDrawPose(canvas, frame) {
  if (!frame?.p?.length || frame.multi || frame.swap) return;
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.lineWidth = Math.max(2, canvas.width / 350);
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

function SprintPredictions({ run }) {
  if (!run.auto) return null;
  return (
    <details>
      <summary>Otomatik ve onaylı kareler</summary>
      <small>Modelin ilk ayağı · {run.auto.foot == null ? '—' : sprintFoot(run.auto.foot)}</small>
      <div className="sp-scroll">
        <table>
          <thead>
            <tr>
              <th>Olay</th>
              <th>Otomatik</th>
              <th>Güven</th>
              <th>Onaylı</th>
            </tr>
          </thead>
          <tbody>
            {run.marks.map((m, i) => {
              const a = run.auto.marks[i],
                s = run.auto.scores[i];
              if (m == null && a == null) return null;
              return (
                <tr key={i}>
                  <th>
                    {Math.floor(i / 2) + 1}. {i % 2 ? 'TO' : 'TD'}
                  </th>
                  <td>{a == null ? '—' : a + 1}</td>
                  <td>{s == null ? '—' : s + ' / 100'}</td>
                  <td>{m == null ? '—' : m + 1}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}
