/* ═══ FMS GÖRSEL ANALİZİ — hareketlerin fotoğrafları ve üzerlerindeki elle ölçümler ═══
   Hesap ve kayıt `FmsMeasure`'da (041); burada yalnız ekran var. Ölçümler resmî FMS puanını
   değiştirmez ve fotoğrafın dosyasına yazılmaz. Stili 19zzzz-akis.css, `fma-*`. */
const FMA_VIEWS = { front: ['Ön görünüm', 'Front view'], side: ['Yan görünüm', 'Side view'], back: ['Arka görünüm', 'Back view'] };
const FMA_SIDES = { right: ['Sağ', 'Right'], left: ['Sol', 'Left'], both: ['Bilateral', 'Bilateral'] };
const FMA_POS = { start: ['Başlangıç', 'Start'], mid: ['Ara pozisyon', 'Mid position'], end: ['Son pozisyon', 'End position'] };
// Etiket, kısa tarif.
const FMA_TOOLS = {
  angle: ['Açı', 'Angle', 'Üç nokta koy. İkincisi eklemin merkezi. Düz eklem 180° okunur.', 'Place three points. The second is the joint centre. A straight joint reads 180°.'],
  horizontal: ['Yatay eğim', 'Slope to horizontal', 'Çizginin iki ucunu koy.', 'Place both ends of the line.'],
  vertical: ['Dikey eğim', 'Slope to vertical', 'Çizginin iki ucunu koy.', 'Place both ends of the line.'],
  lines: ['İki çizgi arası', 'Between two lines', 'Önce ilk çizginin, sonra ikincinin iki ucunu koy.', 'Place both ends of the first line, then of the second.'],
  ref: ['Referans çizgisi', 'Reference line', 'Hizalanmayı görmek için iki nokta koy.', 'Place two points to check the alignment.'],
  distance: ['Mesafe', 'Distance', 'İki nokta koy.', 'Place two points.'],
  point: ['Anatomik nokta', 'Landmark', 'Noktayı koy.', 'Place the point.'],
  cal: ['Kalibrasyon', 'Calibration', 'Uzunluğu bilinen bir cismin iki ucunu koy.', 'Place both ends of an object of known length.'],
};
const FMA_NAMES = {
  flex: ['Fleksiyon', 'Flexion'], ext: ['Ekstansiyon', 'Extension'], df: ['Dorsifleksiyon', 'Dorsiflexion'], pf: ['Plantar fleksiyon', 'Plantar flexion'],
  abd: ['Abduksiyon', 'Abduction'], add: ['Adduksiyon', 'Adduction'], frontal: ['Frontal düzlem açısı', 'Frontal plane angle'], tibia: ['Tibia eğimi', 'Tibial lean'],
  lateral: ['Lateral tilt', 'Lateral tilt'], anterior: ['Anterior tilt', 'Anterior tilt'], forward: ['Öne eğim', 'Forward lean'], side: ['Lateral eğim', 'Lateral lean'],
  up: ['Yukarı rotasyon', 'Upward rotation'], align: ['Hizalanma', 'Alignment'],
};
const FMA_REGIONS = {
  ankle: ['Ayak bileği', 'Ankle', ['df', 'pf', 'tibia', 'align']],
  knee: ['Diz', 'Knee', ['flex', 'ext', 'frontal', 'align']],
  hip: ['Kalça', 'Hip', ['flex', 'ext', 'abd', 'add']],
  pelvis: ['Pelvis', 'Pelvis', ['lateral', 'anterior']],
  trunk: ['Gövde', 'Trunk', ['forward', 'side']],
  shoulder: ['Omuz', 'Shoulder', ['flex', 'ext', 'abd', 'align']],
  scapula: ['Skapula', 'Scapula', ['up', 'align']],
  elbow: ['Dirsek', 'Elbow', ['flex', 'ext']],
};
const fmaL = (x) => (x ? L(x[0], x[1]) : '');
const fmaNum = (v) => (REPORT_LANG === 'en' ? v.toFixed(1) : v.toFixed(1).replace('.', ','));
const fmaVal = (v, unit) => fmaNum(v) + (unit === '°' ? '°' : ' ' + unit);
/* "Sol diz — Fleksiyon". Bölgesi olmayan ölçüm aracının adıyla anılır. */
function fmaTitle(m) {
  const name = m.name ? fmaL(FMA_NAMES[m.name]) || m.name : '';
  const r = fmaL(FMA_REGIONS[m.region]), s = fmaL(FMA_SIDES[m.side]);
  const part = r && s ? s + ' ' + r.toLocaleLowerCase(REPORT_LANG === 'en' ? 'en' : 'tr') : r || s;
  return [part, name || fmaL(FMA_TOOLS[m.tool])].filter(Boolean).join(' — ');
}
/* Eğimin yönü görüntüye göredir: kameranın sağı sporcunun sağı olmayabilir. */
const fmaWay = (tool, v) => {
  const w = FmsMeasure.way(tool, v);
  if (!w) return '';
  return tool === 'horizontal'
    ? w === 'right' ? L('görselde sağ uç yüksek', 'right end of the image higher') : L('görselde sol uç yüksek', 'left end of the image higher')
    : w === 'right' ? L('görselde sağa eğik', 'leans right in the image') : L('görselde sola eğik', 'leans left in the image');
};
const fmaShow = (tool, v, unit) => fmaVal(FmsMeasure.sloped(tool) ? Math.abs(v) : v, unit);
const fmaShotName = (s) => [fmaL(FMA_VIEWS[s.view]), fmaL(FMA_SIDES[s.side])].filter(Boolean).join(' · ');

/* Dosyayı hiç değiştirmeden yükler, yanına ekranlar ve çıktılar için küçük bir kopya koyar. */
async function fmaUpload(file, progress) {
  const url = URL.createObjectURL(file);
  let size;
  try {
    size = await new Promise((ok, no) => {
      const img = new Image();
      img.onload = () => ok({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => no(new Error(L('Görsel açılamadı. JPEG veya PNG dosyası seç.', 'The image could not be opened. Choose a JPEG or PNG file.')));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
  const sm = await new Promise((ok) => handleImageUpload(file, 'tests', ok));
  try {
    return { ...size, sm, src: await uploadMedia(file, 'fms', progress, file.name), full: true };
  } catch (e) {
    warnStorageFailure(e);
    return { ...size, sm: '', src: sm, full: false };
  }
}

/* ── Yükleme: hareket başına üç alan, hiçbiri zorunlu değil ─────────────────────────────── */
/* Yedi hareketten biri açık durur: açılışta görseli olan ilk hareket. */
function FmsImages({ fms, date, save }) {
  const count = (id) => FmsMeasure.shots(fms, id).length;
  const [pick, setPick] = useState(null);
  const it = FMS_ITEMS.find((x) => x.id === pick) || FMS_ITEMS.find((x) => count(x.id)) || FMS_ITEMS[0];
  return (
    <div className="fma-images">
      <h4>{L('Görsel analizi', 'Image analysis')}</h4>
      <div className="fma-moves" role="group" aria-label={L('FMS hareketi seç', 'Pick an FMS movement')} lang="en">
        {FMS_ITEMS.map((x) => (
          <button key={x.id} type="button" aria-pressed={x === it} onClick={() => setPick(x.id)}>{x.en}{count(x.id) > 0 && <small>{count(x.id)}</small>}</button>
        ))}
      </div>
      <FmsShotSlots key={it.id} fms={fms} move={it.id} title={it.en} date={date} save={save} />
    </div>
  );
}
function FmsShotSlots({ fms, move, title, date, save }) {
  const shots = FmsMeasure.shots(fms, move);
  const [open, setOpen] = useState(null);
  const spare = FmsMeasure.views.filter((v) => !shots.some((s) => s.view === v)).slice(0, Math.max(0, 3 - shots.length));
  while (shots.length + spare.length < 3) spare.push('front');
  return (
    <div className="fma-slots">
      {shots.map((s) => (
        <FmsSlot key={s.id} shot={s} fms={fms} move={move} save={save} open={() => setOpen(s.id)} />
      ))}
      {spare.map((v, i) => (
        <FmsSlot key={v + i} view={v} fms={fms} move={move} save={save} />
      ))}
      {open && <FmsStudio fms={fms} shots={shots} start={open} title={title} date={date} save={save} close={() => setOpen(null)} />}
    </div>
  );
}
function FmsSlot({ shot, view, fms, move, save, open }) {
  const input = useRef(null);
  const [tag, setTag] = useState({ view: view || 'front', side: '' });
  const [busy, setBusy] = useState(null), [note, setNote] = useState('');
  const now = shot || tag;
  const set = (patch) => (shot ? save((f) => FmsMeasure.setShot(f, shot.id, patch)) : setTag({ ...tag, ...patch }));
  const put = (x) => save((f) => FmsMeasure.addShot(f, { id: uid(), move, view: tag.view, side: tag.side, pos: 'end', sm: '', w: 0, h: 0, cal: null, ...x }));
  const take = async (file) => {
    if (!file || busy != null) return;
    setNote('');
    setBusy(0);
    try {
      const { full, ...x } = await fmaUpload(file, setBusy);
      put(full ? x : { ...x, lite: true });
    } catch (e) {
      setNote(e.message);
    }
    setBusy(null);
  };
  const drive = () => {
    const link = prompt(L('Google Drive paylaşım bağlantısını yapıştır:', 'Paste a Google Drive share link:'));
    if (link == null) return;
    const id = driveId(link);
    if (id) put({ src: 'drive:' + id });
    else if (link.trim()) setNote(L('Bağlantıda Drive dosyası bulunamadı.', 'No Drive file found in that link.'));
  };
  const count = shot ? FmsMeasure.marks(fms, shot.id).length : 0;
  const name = fmaShotName(now);
  return (
    <figure className="fma-slot" onPaste={(e) => { const f = !shot && imageFileFromPaste(e); if (f) { e.preventDefault(); take(f); } }}>
      <div className="fma-box">
        {shot ? (
          <>
            <button type="button" className="fma-pic" onClick={open} aria-label={name + ' — ' + L('Ölçüm yap', 'Measure')}>
              {hasMedia(shot.src) ? <img src={mediaSrc(shot.sm || shot.src)} alt="" loading="lazy" /> : <span>{L('Görsel bu cihazda yok', 'Image is not on this device')}</span>}
              <b>{count ? L(count + ' ölçüm', count + (count === 1 ? ' measurement' : ' measurements')) : L('Ölçüm yap', 'Measure')}</b>
            </button>
            <button type="button" className="fma-del" onClick={() => confirm(L('Görsel ve üzerindeki ölçümler silinsin mi?', 'Delete the image and its measurements?')) && save((f) => FmsMeasure.dropShot(f, shot.id))}>{L('Sil', 'Delete')}</button>
          </>
        ) : (
          <>
            <button type="button" className="fma-pic empty" disabled={busy != null} onClick={() => input.current.click()} aria-label={name + ' — ' + L('Görsel ekle', 'Add image')}>
              <span>{busy != null ? L('Yükleniyor', 'Uploading') + (busy ? ' %' + busy : '') : L('Görsel ekle', 'Add image')}</span>
            </button>
            {busy == null && (
              <div className="fma-alt">
                <button type="button" onClick={() => pasteImageFile(take)}>{L('Yapıştır', 'Paste')}</button>
                <button type="button" onClick={drive}>Drive</button>
              </div>
            )}
          </>
        )}
      </div>
      <figcaption>
        <select aria-label={L('Çekim yönü', 'View')} value={now.view} onChange={(e) => set({ view: e.target.value })}>
          {FmsMeasure.views.map((v) => <option key={v} value={v}>{fmaL(FMA_VIEWS[v])}</option>)}
        </select>
        <select aria-label={L('Taraf', 'Side')} value={now.side} onChange={(e) => set({ side: e.target.value })}>
          <option value="">{L('Taraf yok', 'No side')}</option>
          {['right', 'left'].map((v) => <option key={v} value={v}>{fmaL(FMA_SIDES[v])}</option>)}
        </select>
      </figcaption>
      {note && <p role="alert">{note}</p>}
      {shot?.lite && <p>{L('Orijinal dosya buluta yüklenemedi, küçük kopyası kayıtlı.', 'The original could not be uploaded, a smaller copy is stored.')}</p>}
      {!shot && <input ref={input} type="file" accept="image/*" hidden aria-label={name + ' — ' + L('dosya', 'file')} onChange={(e) => { take(e.target.files[0]); e.target.value = ''; }} />}
    </figure>
  );
}

/* ── Çizim ──────────────────────────────────────────────────────────────────────────────── */
/* Bir ölçümün çizgileri, görselin kendi piksel koordinatlarında. `k`: ekrandaki bir pikselin karşılığı. */
function FmsMarkShape({ m, shot, k, on }) {
  const p = Array.from({ length: Math.floor(m.pts.length / 2) }, (_, i) => [m.pts[i * 2] * shot.w, m.pts[i * 2 + 1] * shot.h]);
  const full = p.length === (m.tool === 'cal' ? 2 : FmsMeasure.tools[m.tool].n);
  const line = (a, b, cls = '') => (
    <g key={a + '|' + b + cls}>
      <line className="halo" x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeWidth={4 * k} />
      <line className={cls} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeWidth={2 * k} strokeDasharray={cls ? 6 * k + ' ' + 5 * k : undefined} />
    </g>
  );
  const parts = [], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let at = p[0];
  if (m.tool === 'angle') {
    if (p[1]) parts.push(line(p[0], p[1]));
    if (p[2]) {
      parts.push(line(p[1], p[2]));
      // Yay, kolların kısasının üçte biri kadar; iç açının tarafında.
      const a = p[0], v = p[1], b = p[2], la = Math.hypot(a[0] - v[0], a[1] - v[1]), lb = Math.hypot(b[0] - v[0], b[1] - v[1]);
      const r = Math.min(34 * k, la / 2, lb / 2);
      if (r > 0) {
        const s = [v[0] + ((a[0] - v[0]) / la) * r, v[1] + ((a[1] - v[1]) / la) * r], e = [v[0] + ((b[0] - v[0]) / lb) * r, v[1] + ((b[1] - v[1]) / lb) * r];
        const turn = (a[0] - v[0]) * (b[1] - v[1]) - (a[1] - v[1]) * (b[0] - v[0]) > 0 ? 1 : 0;
        parts.push(<path key="arc" className="arc" d={`M${s} A${r} ${r} 0 0 ${turn} ${e}`} strokeWidth={2 * k} />);
      }
      at = v;
    }
  } else if (m.tool === 'lines') {
    if (p[1]) parts.push(line(p[0], p[1]));
    if (p[3]) parts.push(line(p[2], p[3]));
    at = p[3] ? mid(mid(p[0], p[1]), mid(p[2], p[3])) : p[0];
  } else if (p[1]) {
    const [a, b] = p;
    if (FmsMeasure.sloped(m.tool)) {
      const flat = m.tool === 'horizontal', low = flat ? (a[0] <= b[0] ? a : b) : a[1] >= b[1] ? a : b, len = Math.hypot(a[0] - b[0], a[1] - b[1]);
      parts.push(line(low, flat ? [low[0] + len, low[1]] : [low[0], low[1] - len], 'axis'));
    }
    parts.push(line(a, b, m.tool === 'ref' ? 'ref' : m.tool === 'cal' ? 'cal' : ''));
    at = mid(a, b);
  }
  const v = m.tool === 'cal' ? null : FmsMeasure.value(m, shot);
  const text = v ? fmaShow(m.tool, v.v, v.unit) : m.tool === 'cal' ? (shot.cal?.cm ? shot.cal.cm + ' cm' : '') : m.tool === 'point' ? fmaTitle(m) : '';
  const size = 13 * k, tx = Math.min(shot.w - 60 * k, at[0] + 12 * k), ty = Math.max(size * 1.4, at[1] - 12 * k);
  return (
    <g className={'fma-m' + (on ? ' on' : '')} data-mark={m.id}>
      {parts}
      {p.map((q, i) => (
        <g key={i} className="dot">
          {on && <circle className="grip" cx={q[0]} cy={q[1]} r={11 * k} strokeWidth={1.5 * k} />}
          <circle cx={q[0]} cy={q[1]} r={(on ? 3 : 4) * k} strokeWidth={1.5 * k} />
        </g>
      ))}
      {full && text && <text x={tx} y={ty} fontSize={size} strokeWidth={4 * k}>{text}</text>}
    </g>
  );
}

/* ── Çalışma alanı ──────────────────────────────────────────────────────────────────────── */
function FmsStudio({ fms, shots, start, title, date, save, close }) {
  const [id, setId] = useState(start);
  const stored = FmsMeasure.find(fms, id);
  const [size, setSize] = useState({ w: 0, h: 0 }), [lost, setLost] = useState(false);
  const shot = stored && { ...stored, w: stored.w || size.w, h: stored.h || size.h };
  const all = FmsMeasure.marks(fms, id);
  const [tool, setTool] = useState(''), [draft, setDraft] = useState([]), [sel, setSel] = useState(null);
  const [drag, setDrag] = useState(null), [layer, setLayer] = useState(true);
  const box = useRef(null), inner = useRef(null), touch = useRef({ points: new Map() });
  const [room, setRoom] = useState({ w: 0, h: 0 }), [cam, setCam] = useState({ z: 1, x: 0, y: 0 });
  const ready = shot && shot.w > 0 && shot.h > 0 && room.w > 0;
  const fit = ready ? Math.min(room.w / shot.w, room.h / shot.h) : 0;
  const k = fit ? 1 / (fit * cam.z) : 1;
  // Görsel kutudan küçükse ortada durur, büyükse kenarı kutunun içine giremez.
  const clamp = (c, r = room) => {
    const edge = (span, pic, at) => (pic <= span ? (span - pic) / 2 : Math.min(0, Math.max(span - pic, at)));
    const f = Math.min(r.w / shot.w, r.h / shot.h);
    return { z: c.z, x: edge(r.w, shot.w * f * c.z, c.x), y: edge(r.h, shot.h * f * c.z, c.y) };
  };
  const view = ready ? clamp(cam) : cam;
  const zoom = (z, px = room.w / 2, py = room.h / 2) => setCam((c0) => {
    const c = clamp(c0), to = Math.min(10, Math.max(1, z));
    return clamp({ z: to, x: px - ((px - c.x) * to) / c.z, y: py - ((py - c.y) * to) / c.z });
  });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setRoom({ w: el.clientWidth, h: el.clientHeight });
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  // Tekerlek sayfayı değil görseli oynatır; React'in dinleyicisi bunu engelleyemiyor.
  const wheel = useRef(null);
  wheel.current = (e) => {
    e.preventDefault();
    const [x, y] = spot(e);
    zoom(cam.z * Math.exp(-e.deltaY / 400), x, y);
  };
  useEffect(() => {
    const el = box.current, on = (e) => wheel.current(e);
    el.addEventListener('wheel', on, { passive: false });
    return () => el.removeEventListener('wheel', on);
  }, []);
  const back = useRef(null);
  back.current = () => (tool ? pick('') : close());
  useEffect(() => {
    const before = document.activeElement, key = (e) => e.key === 'Escape' && back.current();
    window.addEventListener('keydown', key);
    box.current?.closest('.fma').focus();
    return () => {
      window.removeEventListener('keydown', key);
      before?.focus?.();
    };
  }, []);
  const pick = (t) => {
    setTool(t === tool ? '' : t);
    setDraft([]);
    setSel(null);
    setLayer(true);
  };
  const go = (to) => {
    pick('');
    setId(to);
    setLost(false);
    setSize({ w: 0, h: 0 });
    setCam({ z: 1, x: 0, y: 0 });
  };
  // Ekran pikselinden kutunun kendi pikseline (sayfa ölçeği) ve görselin kesrine.
  const spot = (e) => {
    const r = box.current.getBoundingClientRect(), s = box.current.clientWidth / r.width;
    return [(e.clientX - r.left) * s, (e.clientY - r.top) * s, s];
  };
  const norm = (e) => {
    const r = inner.current.getBoundingClientRect(), in1 = (v) => Math.min(1, Math.max(0, v));
    return [in1((e.clientX - r.left) / r.width), in1((e.clientY - r.top) / r.height)];
  };
  const cal = shot?.cal?.pts ? { id: 'cal', tool: 'cal', shot: id, pts: shot.cal.pts } : null;
  const shown = [...(layer ? all.filter((m) => !m.hidden || m.id === sel) : []), ...(cal && (sel === 'cal' || tool === 'distance') ? [cal] : [])]
    .map((m) => (drag?.id === m.id ? { ...m, pts: drag.pts } : m))
    .sort((a, b) => (a.id === sel) - (b.id === sel));
  // Eski fotoğrafın ölçüsü kayıtta yok; ilk yazımda o da girer.
  const write = (change) => save((f) => change(stored.w ? f : FmsMeasure.setShot(f, id, size)));
  const points = (m, pts) => write((f) => {
    if (m.id === 'cal') return FmsMeasure.setShot(f, id, { cal: { cm: FmsMeasure.find(f, id)?.cal?.cm || null, pts } });
    const live = FmsMeasure.marks(f, id).find((x) => x.id === m.id);
    return live ? FmsMeasure.putMark(f, { ...live, pts }) : f;
  });
  const edit = (patch) => write((f) => {
    const live = FmsMeasure.marks(f, id).find((x) => x.id === sel);
    return live ? FmsMeasure.putMark(f, { ...live, ...patch }) : f;
  });
  const need = tool ? (tool === 'cal' ? 2 : FmsMeasure.tools[tool].n) : 0;
  const place = (p) => {
    const pts = [...draft, ...p];
    if (pts.length < need * 2) return setDraft(pts);
    if (tool === 'cal') {
      points({ id: 'cal' }, pts);
      setSel('cal');
    } else {
      const m = { id: uid(), shot: id, tool, region: '', name: '', side: shot.side || '', pts, note: '', hidden: false };
      write((f) => FmsMeasure.putMark(f, m));
      setSel(m.id);
    }
    setTool('');
    setDraft([]);
  };
  // Dokunulan yere en yakın nokta; seçili ölçümünki öncelikli.
  const nearest = (e) => {
    const r = inner.current.getBoundingClientRect(), reach = e.pointerType === 'mouse' ? 13 : 24;
    let best = null;
    shown.forEach((m) => {
      for (let i = 0; i < m.pts.length; i += 2) {
        const d = Math.hypot(r.left + m.pts[i] * r.width - e.clientX, r.top + m.pts[i + 1] * r.height - e.clientY) - (m.id === sel ? 8 : 0);
        if (d <= reach && (!best || d < best.d)) best = { d, m, i };
      }
    });
    return best;
  };
  const down = (e) => {
    if (!ready || (e.pointerType === 'mouse' && e.button > 0)) return;
    const t = touch.current;
    e.currentTarget.setPointerCapture(e.pointerId);
    t.points.set(e.pointerId, [e.clientX, e.clientY]);
    if (t.points.size === 2) {
      const [a, b] = [...t.points.values()];
      Object.assign(t, { mode: 'pinch', gap: Math.hypot(a[0] - b[0], a[1] - b[1]), z: cam.z });
      return setDrag(null);
    }
    if (t.points.size > 2) return;
    const hit = tool ? null : nearest(e);
    Object.assign(t, { mode: 'tap', from: [e.clientX, e.clientY], cam: view, hit, grab: hit && norm(e), last: null });
    if (hit) setSel(hit.m.id);
  };
  const move = (e) => {
    const t = touch.current;
    if (!t.points.has(e.pointerId)) return;
    t.points.set(e.pointerId, [e.clientX, e.clientY]);
    if (t.mode === 'pinch') {
      if (t.points.size < 2) return;
      const [a, b] = [...t.points.values()];
      const [x, y] = spot({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 });
      return zoom((t.z * Math.hypot(a[0] - b[0], a[1] - b[1])) / t.gap, x, y);
    }
    const dx = e.clientX - t.from[0], dy = e.clientY - t.from[1];
    if (t.mode === 'tap' && Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 3 : 7)) return;
    t.mode = 'drag';
    if (t.hit) {
      // Parmak noktanın tam üstünde değilse aradaki pay korunur.
      const { m, i } = t.hit, p = norm(e), pts = m.pts.slice();
      [0, 1].forEach((n) => (pts[i + n] = Math.min(1, Math.max(0, m.pts[i + n] + p[n] - t.grab[n]))));
      t.last = pts;
      return setDrag({ id: m.id, pts });
    }
    const s = spot(e)[2];
    setCam(clamp({ z: t.cam.z, x: t.cam.x + dx * s, y: t.cam.y + dy * s }));
  };
  const up = (e) => {
    const t = touch.current, had = t.points.delete(e.pointerId);
    if (!had) return;
    if (t.mode === 'pinch') {
      if (!t.points.size) t.mode = '';
      return;
    }
    if (e.type === 'pointercancel') return setDrag(null);
    if (t.mode === 'drag' && t.hit && t.last) {
      points(t.hit.m, t.last);
      return setDrag(null);
    }
    if (t.mode !== 'tap') return;
    if (tool) return place(norm(e));
    if (!t.hit) setSel(document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-mark]')?.dataset.mark || null);
  };
  if (!shot) return null;
  const mark = all.find((m) => m.id === sel);
  const custom = mark && mark.name && !FMA_NAMES[mark.name];
  const at = shots.findIndex((s) => s.id === id);
  const select = (label, value, options, on, empty) => (
    <label>
      <span>{label}</span>
      <select value={value} onChange={(e) => on(e.target.value)}>
        {empty && <option value="">{empty}</option>}
        {options.map(([v, x]) => <option key={v} value={v}>{fmaL(x)}</option>)}
      </select>
    </label>
  );
  return ReactDOM.createPortal(
    <div className="fma" role="dialog" aria-modal="true" aria-label={L('Görsel analizi', 'Image analysis')} tabIndex={-1}>
      <header>
        <div>
          <h3>{title}</h3>
          <small>{fmaShotName(shot)} · {fd(date)}</small>
        </div>
        {shots.length > 1 && (
          <div className="fma-nav">
            <button type="button" disabled={at <= 0} onClick={() => go(shots[at - 1].id)}>{L('Önceki', 'Previous')}</button>
            <button type="button" disabled={at >= shots.length - 1} onClick={() => go(shots[at + 1].id)}>{L('Sonraki', 'Next')}</button>
          </div>
        )}
        <button type="button" className="fma-main" onClick={close}>{L('Bitti', 'Done')}</button>
      </header>
      <div className="fma-body">
        <div className="fma-work">
          <div className="fma-tools" role="group" aria-label={L('Ölçüm aracı', 'Measuring tool')}>
            {Object.entries(FMA_TOOLS).map(([t, x]) => (
              <button key={t} type="button" aria-pressed={tool === t} disabled={!ready} onClick={() => pick(t)}>{fmaL(x)}</button>
            ))}
          </div>
          <div ref={box} className={'fma-stage' + (tool ? ' placing' : '')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <div ref={inner} className="fma-canvas" style={ready ? { width: shot.w * fit * view.z, height: shot.h * fit * view.z, transform: `translate(${view.x}px,${view.y}px)` } : undefined}>
              {hasMedia(shot.src) && !lost ? (
                <img key={id} src={mediaSrc(shot.src)} alt={fmaShotName(shot)} draggable={false} onError={() => setLost(true)}
                  onLoad={(e) => setSize({ w: e.target.naturalWidth, h: e.target.naturalHeight })} />
              ) : (
                <p role="alert">{L('Görsel açılamadı.', 'The image could not be opened.')}</p>
              )}
              {ready && (
                <svg viewBox={`0 0 ${shot.w} ${shot.h}`} preserveAspectRatio="none" aria-hidden="true">
                  {shown.map((m) => <FmsMarkShape key={m.id} m={m} shot={shot} k={k} on={m.id === sel} />)}
                  {draft.length > 0 && <FmsMarkShape m={{ id: 'draft', tool, pts: draft }} shot={shot} k={k} on />}
                </svg>
              )}
            </div>
          </div>
          <div className="fma-bar">
            <p role="status">{tool ? L(FMA_TOOLS[tool][2], FMA_TOOLS[tool][3]) + (need > 1 ? ` ${draft.length / 2}/${need}` : '') : ''}</p>
            {draft.length > 0 && <button type="button" onClick={() => setDraft(draft.slice(0, -2))}>{L('Son noktayı geri al', 'Undo last point')}</button>}
            <div className="fma-zoom">
              <button type="button" aria-label={L('Uzaklaştır', 'Zoom out')} disabled={cam.z <= 1} onClick={() => zoom(cam.z / 1.5)}>−</button>
              <button type="button" aria-label={L('Görseli sığdır', 'Fit image')} onClick={() => zoom(1)}>%{Math.round(cam.z * 100)}</button>
              <button type="button" aria-label={L('Yakınlaştır', 'Zoom in')} disabled={cam.z >= 10} onClick={() => zoom(cam.z * 1.5)}>+</button>
            </div>
          </div>
        </div>
        <aside>
          <section className="fma-form two">
            {select(L('Çekim yönü', 'View'), shot.view, Object.entries(FMA_VIEWS), (v) => write((f) => FmsMeasure.setShot(f, id, { view: v })))}
            {select(L('Hareket pozisyonu', 'Position in the movement'), shot.pos || 'end', Object.entries(FMA_POS), (v) => write((f) => FmsMeasure.setShot(f, id, { pos: v })))}
          </section>
          {sel === 'cal' && cal && (
            <section className="fma-form" aria-label={L('Kalibrasyon', 'Calibration')}>
              <h4>{L('Kalibrasyon', 'Calibration')}</h4>
              <label>
                <span>{L('Çizginin gerçek uzunluğu (cm)', 'True length of the line (cm)')}</span>
                <LiveInput type="number" inputMode="decimal" min="0" step="0.1" value={shot.cal.cm ?? ''} onChange={(v) => { const n = parseFloat(String(v).replace(',', '.')); write((f) => FmsMeasure.setShot(f, id, { cal: { pts: FmsMeasure.find(f, id)?.cal?.pts || cal.pts, cm: n > 0 ? n : null } })); }} />
              </label>
              <p>{L('Mesafe yalnız bu cisimle aynı düzlemde ve kameraya aynı uzaklıkta doğrudur.', 'Distances hold only in the same plane as this object, at the same distance from the camera.')}</p>
              <button type="button" onClick={() => { write((f) => FmsMeasure.setShot(f, id, { cal: null })); setSel(null); }}>{L('Kalibrasyonu sil', 'Delete calibration')}</button>
            </section>
          )}
          {mark && (
            <section key={mark.id} className="fma-form two" aria-label={L('Seçili ölçüm', 'Selected measurement')}>
              <h4>{fmaTitle(mark)}</h4>
              {select(L('Anatomik bölge', 'Region'), mark.region, Object.entries(FMA_REGIONS), (v) => edit({ region: v, name: custom || FMA_REGIONS[v]?.[2].includes(mark.name) ? mark.name : '' }), L('Seç', 'Choose'))}
              {select(L('Taraf', 'Side'), mark.side, Object.entries(FMA_SIDES), (v) => edit({ side: v }), L('Yok', 'None'))}
              {select(L('Ölçüm adı', 'Name'), custom ? '' : mark.name, (FMA_REGIONS[mark.region]?.[2] || Object.keys(FMA_NAMES)).map((n) => [n, FMA_NAMES[n]]), (v) => edit({ name: v }), L('Seç', 'Choose'))}
              <label>
                <span>{L('Özel ad', 'Custom name')}</span>
                <LiveInput type="text" maxLength={60} value={custom ? mark.name : ''} onChange={(v) => (v.trim() || custom) && edit({ name: v })} />
              </label>
              <label className="wide">
                <span>{L('Not', 'Note')}</span>
                <LiveTextarea rows={2} maxLength={500} value={mark.note || ''} onChange={(v) => edit({ note: v })} />
              </label>
              {mark.tool === 'distance' && !shot.cal?.cm && <p className="wide">{L('Mesafe için önce Kalibrasyon aracıyla uzunluğu bilinen bir cismi işaretle.', 'Mark an object of known length with the Calibration tool first.')}</p>}
              <div className="wide fma-acts">
                <button type="button" onClick={() => edit({ hidden: !mark.hidden })}>{mark.hidden ? L('Göster', 'Show') : L('Gizle', 'Hide')}</button>
                <button type="button" onClick={() => { write((f) => FmsMeasure.dropMark(f, mark.id)); setSel(null); }}>{L('Ölçümü sil', 'Delete measurement')}</button>
              </div>
            </section>
          )}
          <section>
            <div className="fma-lh">
              <h4>{L('Ölçümler', 'Measurements')}</h4>
              {all.length > 0 && <button type="button" aria-pressed={layer} onClick={() => { setLayer(!layer); setSel(null); }}>{L('Görselde göster', 'Show on image')}</button>}
            </div>
            {all.length || cal ? (
              <ul className="fma-list">
                {all.map((m) => {
                  const v = FmsMeasure.value(m, shot);
                  return (
                    <li key={m.id} className={m.hidden ? 'off' : ''}>
                      <button type="button" aria-pressed={sel === m.id} onClick={() => { pick(''); setSel(sel === m.id ? null : m.id); }}>
                        <span>{fmaTitle(m)}{v && fmaWay(m.tool, v.v) && <small>{fmaWay(m.tool, v.v)}</small>}{m.hidden && <small>{L('gizli', 'hidden')}</small>}</span>
                        <b>{v ? fmaShow(m.tool, v.v, v.unit) : ''}</b>
                      </button>
                    </li>
                  );
                })}
                {cal && (
                  <li>
                    <button type="button" aria-pressed={sel === 'cal'} onClick={() => { pick(''); setSel(sel === 'cal' ? null : 'cal'); }}>
                      <span>{L('Kalibrasyon', 'Calibration')}</span>
                      <b>{shot.cal.cm ? shot.cal.cm + ' cm' : '—'}</b>
                    </button>
                  </li>
                )}
              </ul>
            ) : (
              <p>{L('Bir araç seç ve noktaları görselin üzerine koy. Noktalar sonra sürüklenebilir.', 'Choose a tool and place the points on the image. They can be dragged afterwards.')}</p>
            )}
          </section>
        </aside>
      </div>
    </div>,
    document.body,
  );
}

/* ── Karşılaştırma ──────────────────────────────────────────────────────────────────────── */
/* Seçilen testin etiketli ölçümleri, her biri aynı ölçümün bir önceki testteki değeriyle. */
function FmsCompare({ tests, test }) {
  const rows = useMemo(() => FmsMeasure.compare(tests, test), [tests, test]);
  const loose = FmsMeasure.shots(test.fms)
    .flatMap((s) => FmsMeasure.marks(test.fms, s.id).filter((m) => !m.region && FmsMeasure.value(m, s))).length;
  if (!rows.length && !loose) return null;
  const order = Object.keys(FMA_REGIONS);
  const groups = FMS_ITEMS.map((it) => ({
    it,
    rows: rows.filter((r) => r.move === it.id).sort((a, b) => order.indexOf(a.mark.region) - order.indexOf(b.mark.region) || b.mark.side.localeCompare(a.mark.side)),
  })).filter((g) => g.rows.length);
  const cell = (r, v) => <>{fmaShow(r.mark.tool, v, r.unit)}{fmaWay(r.mark.tool, v) && <small>{fmaWay(r.mark.tool, v)}</small>}</>;
  const signed = (r, v) => (v > 0 ? '+' : v < 0 ? '−' : '') + fmaVal(Math.abs(v), r.unit);
  return (
    <div className="fma-cmp">
      <h4>{L('Görsel ölçümlerin karşılaştırması', 'Comparison of image measurements')}</h4>
      {groups.length > 0 && (
        <table aria-label={L('Görsel ölçümlerin karşılaştırması', 'Comparison of image measurements')}>
          <thead>
            <tr>
              {[L('Ölçüm', 'Measurement'), L('Önceki tarih', 'Previous date'), L('Önceki değer', 'Previous value'), L('Güncel tarih', 'Current date'), L('Güncel değer', 'Current value'), L('Mutlak değişim', 'Absolute change'), L('Sağ-sol farkı', 'Right-left difference')]
                .map((h) => <th key={h} scope="col">{h}</th>)}
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g.it.id}>
              <tr className="g"><th scope="rowgroup" colSpan={7} lang="en">{g.it.en}</th></tr>
              {g.rows.map((r) => (
                <tr key={r.key}>
                  <th scope="row">{fmaTitle(r.mark)}<small>{[fmaL(FMA_TOOLS[r.mark.tool]), fmaShotName(r.shot), fmaL(FMA_POS[r.shot.pos || 'end'])].join(' · ')}</small></th>
                  <td data-l={L('Önceki tarih', 'Previous date')}>{r.prev ? fd(r.prev.date) : '—'}</td>
                  <td data-l={L('Önceki değer', 'Previous value')}>{r.prev ? cell(r, r.prev.v) : '—'}</td>
                  <td data-l={L('Güncel tarih', 'Current date')}>{fd(test.date)}</td>
                  <td data-l={L('Güncel değer', 'Current value')}><b>{cell(r, r.v)}</b></td>
                  <td data-l={L('Mutlak değişim', 'Absolute change')}>{r.change ? <>{r.change.turned ? fmaVal(Math.abs(r.change.v), r.unit) : signed(r, r.change.v)}{r.change.turned && <small>{L('yön değişti', 'direction changed')}</small>}</> : '—'}</td>
                  <td data-l={L('Sağ-sol farkı', 'Right-left difference')}>{r.gap != null ? signed(r, r.gap) : '—'}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      )}
      {loose > 0 && <p>{L(`${loose} ölçümde bölge etiketi yok, bu yüzden karşılaştırılmadı.`, `${loose} measurement(s) have no region and were not compared.`)}</p>}
      {groups.length > 0 && <p>{L('Yalnız hareketi, çekim yönü, pozisyonu, bölgesi, aracı, adı ve tarafı aynı ölçümler karşılaştırılır. Açının değişmesi tek başına gelişme ya da gerileme göstermez. Sağ-sol farkı sağ eksi soldur.', 'Only measurements with the same movement, view, position, region, tool, name and side are compared. A change in an angle is not by itself progress or decline. The right-left difference is right minus left.')}</p>}
    </div>
  );
}
