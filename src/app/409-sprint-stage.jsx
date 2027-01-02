// The video of the full analysis: one decoder, a canvas with the joints and angles drawn over the
// frame they belong to, single frames and slow playback. The drawing uses the frame number that
// comes with each picture, so picture and measurement can not drift apart.
const sprintVideoJoints = {
  11: 'omuz', 13: 'dirsek', 15: 'el bileği', 23: 'kalça', 25: 'diz', 27: 'ayak bileği', 29: 'topuk', 31: 'ayak ucu',
};
const sprintVideoJoint = (k) => sprintFoot(1 - (k % 2)) + ' ' + sprintVideoJoints[k - 1 + (k % 2)];
const sprintAngleNames = {
  ankle: 'Ayak bileği', knee: 'Diz', hip: 'Kalça', trunk: 'Gövde eğimi', shin: 'Tibia eğimi', shoulder: 'Omuz', elbow: 'Dirsek',
};
const sprintSpeeds = [0.25, 0.5, 1];

// The angles the coach wants to see, on the picture and in the tables. Remembered on this device.
function useSprintAngles() {
  const [keys, setKeys] = useState(() => {
    try {
      const list = JSON.parse(localStorage.getItem('coachos_sprint_angles'));
      if (Array.isArray(list)) return SprintAnalysis.angleKeys.filter((k) => list.includes(k));
    } catch {}
    return ['knee', 'hip', 'trunk'];
  });
  const set = (next) => {
    setKeys(next);
    try {
      localStorage.setItem('coachos_sprint_angles', JSON.stringify(next));
    } catch {}
  };
  return [keys, set];
}
function SprintAnglePick({ keys, set }) {
  const all = SprintAnalysis.angleKeys;
  return (
    <div className="sv-chips" role="group" aria-label="Gösterilen açılar">
      <button aria-pressed={keys.length === all.length} onClick={() => set(keys.length === all.length ? [] : all.slice())}>Tümü</button>
      {all.map((k) => (
        <button key={k} aria-pressed={keys.includes(k)} onClick={() => set(all.filter((x) => (x === k) !== keys.includes(x)))}>
          {sprintAngleNames[k]}
        </button>
      ))}
    </div>
  );
}
// The frame on screen, typed to go to another one.
function SprintFrameInput({ value, count, go }) {
  const [text, setText] = useState(null);
  const commit = () => {
    const n = parseInt(text, 10);
    setText(null);
    if (n > 0 && n !== value) go(Math.min(count, n) - 1);
  };
  return (
    <input
      inputMode="numeric" aria-label="Kare numarası" value={text ?? value}
      onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
      onBlur={() => text != null && commit()} onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
    />
  );
}

// `check` is the key of the video the analysis was made from. 1x is the file's own speed, as in any
// player. The capture rate belongs to the measurements only and never changes the playback.
function useSprintStage(file, { check, draw }) {
  const canvas = useRef(null), worker = useRef(null), picture = useRef(null), want = useRef(0), run = useRef(null), serial = useRef(0);
  const painter = useRef(draw), expected = useRef(check);
  painter.current = draw;
  const [clip, setClip] = useState(null), [progress, setProgress] = useState(0), [error, setError] = useState('');
  const [shown, setShown] = useState(null), [target, setTarget] = useState(0);
  const [playing, setPlaying] = useState(false), [speed, setSpeed] = useState(1);
  const paint = () => {
    if (canvas.current && picture.current) painter.current(canvas.current, picture.current.bitmap, picture.current.frame);
  };
  const show = (data) => {
    picture.current?.bitmap.close();
    picture.current = data;
    want.current = data.frame;
    setTarget(data.frame);
    setShown(data.frame);
  };
  const halt = () => {
    const r = run.current;
    run.current = null;
    setPlaying(false);
    if (!r) return;
    cancelAnimationFrame(r.timer);
    r.queue.forEach((x) => x.bitmap.close());
  };
  // Corrections, toggles and screen changes redraw the picture that is already there.
  useLayoutEffect(paint);
  useEffect(() => {
    const again = () => paint();
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, []);
  useEffect(() => {
    if (!file) return;
    setClip(null);
    setError('');
    setProgress(0);
    setShown(null);
    setSpeed(1);
    let w, waiting = expected.current?.length ? null : true, found = null;
    const fail = (message) => {
      w?.terminate();
      worker.current = null;
      halt();
      setError(message);
    };
    const ready = () => {
      if (!waiting || !found) return;
      setClip(found);
      want.current = 0;
      w.postMessage({ frame: 0 });
    };
    try {
      w = new Worker('sprint-frames.js?v=5');
      worker.current = w;
      w.onerror = () => fail('Video okuyucu başlatılamadı. Sayfayı yenile ve güncel bir tarayıcıda tekrar dene.');
      w.onmessage = ({ data }) => {
        if (data.error) return fail(data.error);
        if (data.progress != null) return setProgress(data.progress);
        if (data.pts) {
          try {
            found = SprintTiming.timeline(data.pts, data.timescale, data.camera);
          } catch (e) {
            return fail(e.message);
          }
          return ready();
        }
        if (data.key) {
          if (expected.current.some((n, i) => n !== data.key[i]))
            return fail('Bu video kayıtla eşleşmiyor. Analizin yapıldığı orijinal dosyayı seç.');
          waiting = true;
          return ready();
        }
        const r = run.current;
        if (data.ended) {
          if (r?.id === data.ended) r.ended = true;
          return;
        }
        if (data.play) {
          if (r?.id === data.play) r.queue.push(data);
          else data.bitmap.close();
          return;
        }
        if (data.frame !== want.current || r) return data.bitmap.close();
        show(data);
      };
      w.postMessage({ file, verify: !waiting });
    } catch {
      fail('Video okuyucu başlatılamadı. Siteyi güncel bir tarayıcıda HTTPS üzerinden aç.');
    }
    return () => {
      halt();
      w?.terminate();
      worker.current = null;
      picture.current?.bitmap.close();
      picture.current = null;
    };
  }, [file]);
  const jump = (i) => {
    if (!clip) return;
    halt();
    const frame = Math.min(clip.count - 1, Math.max(0, i));
    want.current = frame;
    setTarget(frame);
    worker.current?.postMessage({ frame });
  };
  const play = (rate = speed) => {
    if (!clip || !worker.current || shown == null) return;
    halt();
    // Not more pictures than a screen shows. Every one that is shown is an exact frame.
    const from = shown >= clip.count - 1 ? 0 : shown,
      step = Math.max(1, Math.ceil((clip.fileFps * rate) / 60 - 0.01));
    const r = { id: ++serial.current, queue: [], ended: false, began: null };
    run.current = r;
    setPlaying(true);
    worker.current.postMessage({ play: r.id, from, step });
    const tick = (now) => {
      if (run.current !== r) return;
      const head = r.queue[0];
      if (head) {
        const at = (1000 * (clip.clock[head.frame] - clip.clock[from])) / clip.fileFps / rate;
        r.began ??= now - at;
        if (now - r.began >= at) {
          // A slow device plays slower, it does not leave frames out.
          if (now - r.began - at > 120) r.began = now - at;
          r.queue.shift();
          show(head);
          worker.current?.postMessage({ ack: r.id });
        }
      } else if (r.ended) return halt();
      r.timer = requestAnimationFrame(tick);
    };
    r.timer = requestAnimationFrame(tick);
  };
  const stop = () => {
    if (!run.current) return;
    halt();
    worker.current?.postMessage({ stop: true });
  };
  return {
    canvas, clip, error, progress, shown, target, playing, speed, paint, jump, play, stop,
    ready: !!clip && !playing && shown != null && shown === target,
    size: () => picture.current && { w: picture.current.bitmap.width, h: picture.current.bitmap.height },
    pace: (s) => {
      setSpeed(s);
      if (playing) play(s);
    },
  };
}

// Canvas pixel under the pointer and the size of one on screen. The picture is centred in its box.
function sprintSpot(e, c) {
  const r = c.getBoundingClientRect(),
    k = Math.min(r.width / c.width, r.height / c.height);
  return [(e.clientX - r.left - r.width / 2) / k + c.width / 2, (e.clientY - r.top - r.height / 2) / k + c.height / 2, k];
}

// Values next to their joints. Sizes are in screen pixels, `u` is one of them on the canvas.
// `gap` keeps the values clear of the rings while joints are moved.
function sprintDrawAngles(ctx, f, angles, sides, u, full, gap = 9 * u) {
  const at = (k) => (SprintGeometry.valid(f.p[k]) ? f.p[k] : null);
  const mid = (k) => (at(k) && at(k + 1) ? [(f.p[k][0] + f.p[k + 1][0]) / 2, (f.p[k][1] + f.p[k + 1][1]) / 2] : null);
  const boxes = [];
  const label = (p, text, color, low) => {
    ctx.font = '600 ' + 11 * u + 'px Inter, system-ui, sans-serif';
    const w = ctx.measureText(text).width + 6 * u, h = 15 * u;
    // First free place around the joint, so the values stay readable when the legs cross.
    const free = [[1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1], [0, -1.6], [0, 1.6], [1, 2], [-1, 2], [1, -2], [-1, -2], [1, 3], [-1, 3], [1, -3], [-1, -3]]
      .map(([x, y]) => [p[0] + (x > 0 ? gap : x < 0 ? -gap - w : -w / 2), p[1] - h / 2 + y * h])
      .map(([x, y]) => [Math.min(full.x + full.w - w, Math.max(full.x, x)), Math.min(full.y + full.h - h, Math.max(full.y, y))]);
    const [x, y] = free.find(([x, y]) => !boxes.some((b) => x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1])) || free[0];
    boxes.push([x, y, w, h]);
    ctx.fillStyle = '#000000cc';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = low ? '#ffda69' : color;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 3 * u, y + h / 2 + 0.5 * u);
  };
  const arc = (p, a, b, color) => {
    const from = Math.atan2(a[1] - p[1], a[0] - p[0]), to = Math.atan2(b[1] - p[1], b[0] - p[0]);
    const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    ctx.beginPath();
    ctx.arc(p[0], p[1], 13 * u, from, from + turn, turn < 0);
    ctx.lineWidth = 1.5 * u;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  const deg = (r) => Math.round(r.v) + '°' + (r.low ? ' ?' : '');
  ctx.save();
  const [hips, chest] = [mid(23), mid(11)];
  if (angles.trunk[0] && hips && chest) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5 * u;
    ctx.setLineDash([4 * u, 4 * u]);
    ctx.beginPath();
    ctx.moveTo(hips[0], hips[1]);
    ctx.lineTo(hips[0], hips[1] - Math.hypot(chest[0] - hips[0], chest[1] - hips[1]));
    ctx.stroke();
    ctx.setLineDash([]);
    arc(hips, [hips[0], hips[1] - 1], chest, '#ffffff');
    label([(hips[0] + chest[0]) / 2, (hips[1] + chest[1]) / 2], 'Gövde ' + deg(angles.trunk[0]), '#ffffff', angles.trunk[0].low);
  }
  for (const s of sides) {
    const color = s ? '#65e4fc' : '#ffce77';
    for (const [key, a, p, b] of [['knee', 23, 25, 27], ['hip', 11, 23, 25], ['ankle', 25, 27, 31], ['elbow', 11, 13, 15], ['shoulder', 23, 11, 13]]) {
      const r = angles[key][s];
      if (!r) continue;
      arc(at(p + s), at(a + s), at(b + s), color);
      label(at(p + s), deg(r), color, r.low);
    }
    const shin = angles.shin[s];
    if (shin) label([0, 1].map((c) => (at(25 + s)[c] + at(27 + s)[c]) / 2), 'Tibia ' + deg(shin), color, shin.low);
  }
  ctx.restore();
}

// Picture, skeleton, angles and tapes of one frame. `view` is the part that fills the canvas while joints are moved.
function sprintDrawStage(c, bitmap, frame, { a, points, keys = [], sides = [0, 1], view, held, tape }) {
  const box = view || { x: 0, y: 0, w: bitmap.width, h: bitmap.height, z: 1 },
    w = Math.round(box.w * box.z), h = Math.round(box.h * box.z);
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  c.style.setProperty('--video-ratio', String(w / h));
  const ctx = c.getContext('2d');
  ctx.setTransform(box.z, 0, 0, box.z, -box.x * box.z, -box.y * box.z);
  ctx.drawImage(bitmap, 0, 0);
  const u = c.width / (c.getBoundingClientRect().width || c.width) / box.z;
  const f = a && SprintAnalysis.body(a, frame);
  if (f?.p.length && points) {
    const bones = { ...f, p: sides.length === 2 ? f.p : f.p.map((p, k) => (k >= 11 && sides[0] !== 1 - (k % 2) ? null : p)) };
    sprintDrawPose(c, { ...bones, multi: false, swap: false }, box.z);
    const { low } = SprintAnalysis.doubts(f);
    for (const k of f.multi || f.swap ? SprintAnalysis.joints.filter((n) => SprintGeometry.valid(bones.p[n])) : low) {
      if (!bones.p[k]) continue;
      ctx.beginPath();
      ctx.arc(f.p[k][0], f.p[k][1], 6.5 * u, 0, 2 * Math.PI);
      ctx.lineWidth = 2 * u;
      ctx.setLineDash([3 * u, 2.5 * u]);
      ctx.strokeStyle = '#ffda69';
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  if (f?.p.length && keys.length)
    sprintDrawAngles(ctx, f, Object.fromEntries(Object.entries(SprintAnalysis.angles(f, a.dir)).map(([k, v]) => [k, keys.includes(k) ? v : []])), sides, u, box, view ? 16 * u : undefined);
  if (view) sprintDrawHandles(ctx, f, SprintAnalysis.joints, held, 11 * u);
  if (tape)
    for (let i = 0; i < tape.points.length; i += 2) {
      const [x, y] = tape.points.slice(i, i + 2), text = ['0', ...tape.at][i / 2] + ' m';
      ctx.beginPath();
      ctx.arc(x, y, 5 * u, 0, 2 * Math.PI);
      ctx.fillStyle = '#ffda69';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2 * u;
      ctx.fill();
      ctx.stroke();
      ctx.font = '600 ' + 12 * u + 'px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000cc';
      ctx.fillRect(x - 20 * u, y - 28 * u, 40 * u, 17 * u);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(text).replace('.', ','), x, y - 15 * u);
      ctx.textAlign = 'start';
    }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function SprintStage({ stage, fps, label, pointer, className, children }) {
  const { clip, shown, target, playing } = stage;
  const key = (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    stage.jump(target + by);
  };
  const seconds = clip && shown != null ? clip.clock[shown] / fps : 0;
  return (
    <div className={'sv-stage' + (className ? ' ' + className : '')}>
      <canvas ref={stage.canvas} tabIndex="0" aria-label={label} data-frame={shown ?? undefined} onKeyDown={key} {...pointer} />
      {stage.error && <p role="alert">{stage.error}</p>}
      {!clip && !stage.error && (
        <p role="status">
          Video okunuyor… <progress value={stage.progress} max="1" />
        </p>
      )}
      {clip && (
        <>
          <input
            type="range" aria-label="Kare seç" min="0" max={clip.count - 1} value={target}
            onChange={(e) => stage.jump(Number(e.target.value))}
          />
          <div className="sa-nav">
            <button aria-label="Önceki kare" disabled={target <= 0} onClick={() => stage.jump(target - 1)}>‹</button>
            <button className="sa-play" onClick={() => (playing ? stage.stop() : stage.play())}>{playing ? 'Duraklat' : 'Oynat'}</button>
            <button aria-label="Sonraki kare" disabled={target >= clip.count - 1} onClick={() => stage.jump(target + 1)}>›</button>
          </div>
          <div className="sv-bar">
            <span>
              Kare <SprintFrameInput value={(shown ?? target) + 1} count={clip.count} go={stage.jump} /> / {clip.count} · {sprintNum(seconds, 3)} s
            </span>
            <div className="spd-switch" role="group" aria-label="Oynatma hızı">
              {sprintSpeeds.map((s) => (
                <button key={s} aria-pressed={stage.speed === s} onClick={() => stage.pace(s)}>
                  {s}x
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      {children}
    </div>
  );
}
