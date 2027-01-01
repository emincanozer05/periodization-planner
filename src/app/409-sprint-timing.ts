// Capture time is frame distance / confirmed fps. Container time is for
// presentation order and detecting gaps only. Indices are zero-based.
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

  function timeline(pts: number[], scale: number) {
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
    return { fileFps, gaps, count: pts.length };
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
    if (clip.gaps.some(i => i >= indices[0] && i < indices[indices.length - 1]))
      throw Error('İşaretli aralıkta kare süreleri düzensiz. Orijinal, sabit hızlı videoyu seç.');

    const timing = fps >= 120;
    const steps = [0, 2, 4, 6].map(n => {
      const td = indices[n], to = indices[n + 1], next = indices[n + 2];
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

  type Day = { date: string; sprintAccel?: { v: number; trials: Record<number, ReturnType<typeof measure>> } };
  function save(tests: Day[] = [], blank: Day, trial: number, run: ReturnType<typeof measure>) {
    if (![1, 2, 3].includes(trial)) throw Error('Deneme numarası geçersiz.');
    const day = tests.find(t => t.date === blank.date && t.sprintAccel) || tests.find(t => t.date === blank.date);
    const sprintAccel = { v: 1, trials: { ...day?.sprintAccel?.trials, [trial]: run } };
    return day ? tests.map(t => t === day ? { ...t, sprintAccel } : t) : [...tests, { ...blank, sprintAccel }];
  }

  return { timeline, gates, measure, save };
})();
