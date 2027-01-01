// Capture time is frame distance / capture fps. Where the file shows a longer step between two
// frames (phones film with a variable rate), its own timestamps say how many frames are missing.
// Indices are zero-based.
const SprintTiming = (() => {
  type Mark = number | null;
  // A distance from the start the coach chose, in metres, and its photocell time if there is one.
  type Gate = { m: number; s: number | null };
  type Input = {
    marks: Mark[];
    fps: number;
    confirmed: boolean;
    foot: 0 | 1;
    legCm: number;
    gates: Gate[];
  };
  const positive = (x: number) => Number.isFinite(x) && x > 0;

  // `camera` is the rate the camera wrote into the file, if it did.
  function timeline(pts: number[], scale: number, camera: number | null = null) {
    if (!positive(scale) || pts.length < 2 || !Number.isFinite(pts[0]))
      throw Error('Video zaman bilgisi okunamadı.');
    const deltas = pts.slice(1).map((p, i) => p - pts[i]);
    if (!deltas.every(positive)) throw Error('Kare zamanları eksik veya tekrarlı. Orijinal videoyu seç.');
    const dt = [...deltas].sort((a, b) => a - b)[Math.floor(deltas.length / 2)];
    // Low-resolution timescales can alternate between e.g. 4 and 5 ticks at 240 fps.
    const gaps: number[] = [];
    let sum = 0;
    deltas.forEach((d, i) => {
      if (Math.abs(d - dt) > Math.max(1, dt * 0.22)) gaps.push(i);
      else sum += d;
    });
    const fileFps = scale * (deltas.length - gaps.length) / sum;
    // Position of every frame in regular frame steps. The index itself while nothing is missing.
    const regular = sum / (deltas.length - gaps.length);
    const clock = [0];
    deltas.forEach((d, i) => clock.push(clock[i] + (gaps.includes(i) ? d / regular : 1)));
    const known = camera !== null && camera >= fileFps * 0.99;
    const rate = known ? camera : fileFps,
      whole = Math.round(rate);
    return {
      fileFps,
      gaps,
      count: pts.length,
      clock,
      known,
      // What is used unless the coach types another one.
      rate: Math.abs(rate - whole) < 0.01 * rate ? whole : +rate.toFixed(3),
    };
  }

  function gates(list: Gate[]): Gate[] {
    const all = list.map(({ m, s }) => ({ m, s })).sort((a, b) => a.m - b.m);
    if (all.some((g, i) => !positive(g.m) || (i > 0 && g.m === all[i - 1].m))) throw Error('Mesafeleri kontrol et.');
    if (all.some((g) => g.s !== null && !positive(g.s)))
      throw Error('Fotosel süresini kontrol et. Ölçmediysen boş bırak.');
    const timed = all.filter((g) => g.s !== null);
    if (timed.some((g, i) => i > 0 && g.s! <= timed[i - 1].s!)) throw Error('Uzun mesafenin süresi daha uzun olmalı.');
    return all;
  }

  function measure(clip: ReturnType<typeof timeline>, input: Input) {
    const { fps, confirmed, foot, legCm, marks } = input;
    if (!confirmed || !positive(fps)) throw Error('Gerçek çekim hızını onayla.');
    if (fps < clip.fileFps * 0.99) throw Error('Çekim hızı dosya hızından düşük. FPS değerini kontrol et.');
    if (foot !== 0 && foot !== 1) throw Error('İlk basan ayağı seç.');
    if (!positive(legCm)) throw Error('Bacak boyunu santimetre olarak gir.');
    const times = gates(input.gates);
    if (marks.length !== 9) throw Error('İlk dört adımı işaretle.');
    const indices: number[] = [];
    for (let n = 0; n < marks.length; n++) {
      const i = marks[n];
      if (i === null && n === 8) break;
      if (i === null || !Number.isInteger(i) || i < 0 || i >= clip.count)
        throw Error('İlk dört adımın basış ve kalkış karelerini işaretle.');
      if (n && (i < indices[n - 1] || (n % 2 === 1 && i === indices[n - 1])))
        throw Error('Kare sırasını kontrol et. Her basıştan sonra aynı ayağın kalkışı gelmeli.');
      indices.push(i);
    }
    const timing = fps >= 120;
    // A dropped frame is one long step. Many uneven steps in a row are an edited speed, as in the
    // slow-motion effect of phones, and then the timestamps are not those of the run any more.
    const last = indices[indices.length - 1];
    if (timing && clip.gaps.some((g, n) => g >= indices[0] && g + 3 < last && clip.gaps[n + 3] === g + 3))
      throw Error('Videonun hızı işaretli aralıkta değişiyor. Ağır çekim efekti uygulanmamış orijinali seç.');
    const steps = [0, 2, 4, 6].map(n => {
      const [td, to, next] = [n, n + 1, n + 2].map((k) => clip.clock[indices[k]]);
      return {
        contact: timing ? 1000 * (to - td) / fps : null,
        flight: timing && next != null ? 1000 * (next - to) / fps : null,
        hz: timing && next != null ? fps / (next - td) : null,
      };
    });
    const avg = (key: keyof typeof steps[number]) => {
      const values = steps.map(s => s[key]).filter((v): v is number => v !== null);
      return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    };
    const mean = { contact: avg('contact'), flight: avg('flight'), hz: avg('hz') };
    // Explicit allowlist. Never spread UI state, video metadata or frame images here.
    return { fps, fileFps: clip.fileFps, foot, legCm, gates: times, marks: marks.slice(), steps, mean };
  }

  // Steps per second between the landings marked so far.
  function cadence(clip: ReturnType<typeof timeline>, marks: Mark[], fps: number) {
    const on: number[] = [];
    for (const n of [0, 2, 4, 6, 8]) {
      if (marks[n] == null) break;
      on.push(clip.clock[marks[n]!]);
    }
    return on.length < 3 ? null : (fps * (on.length - 1)) / (on[on.length - 1] - on[0]);
  }
  // The first steps of a sprint come at about 3.5 to 5 per second. Half or double of that means that
  // the capture rate is wrong, for example a slow-motion file taken at its playing speed.
  const human = (hz: number | null) => hz !== null && hz >= 2.6 && hz <= 6.2;
  function rate(clip: ReturnType<typeof timeline>, marks: Mark[], fps: number) {
    const hz = cadence(clip, marks, fps);
    if (hz === null || !positive(hz) || human(hz)) return null;
    const off = (r: number) => Math.abs(Math.log((hz * r) / fps / 4.2));
    const [best] = rates(clip).sort((a, b) => off(a) - off(b));
    return best && human((hz * best) / fps) ? { hz, fps: best } : null;
  }
  // Rates cameras film at, none below the speed of the file.
  const rates = (clip: ReturnType<typeof timeline>) =>
    [...new Set([clip.rate, Math.round(clip.fileFps), 120, 240, 480, 960])].filter((r) => r >= clip.fileFps * 0.99);

  type Day = { date: string; sprintAccel?: { v: number; trials: Record<number, ReturnType<typeof measure>> } };
  function save(tests: Day[] = [], blank: Day, trial: number, run: ReturnType<typeof measure>) {
    if (![1, 2, 3].includes(trial)) throw Error('Deneme numarası geçersiz.');
    const day = tests.find(t => t.date === blank.date && t.sprintAccel) || tests.find(t => t.date === blank.date);
    const sprintAccel = { v: 1, trials: { ...day?.sprintAccel?.trials, [trial]: run } };
    return day ? tests.map(t => t === day ? { ...t, sprintAccel } : t) : [...tests, { ...blank, sprintAccel }];
  }

  return { timeline, gates, measure, cadence, human, rate, rates, save };
})();
