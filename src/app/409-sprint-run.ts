// First four steps, from the model's output to the saved trial. The numbers of a saved trial are stored
// and never change by themselves, `renew` is only called when the coach asks for it.
const SprintRun = (() => {
  type Clip = ReturnType<typeof SprintTiming.timeline>;
  type Shape = ReturnType<typeof SprintGeometry.measure>;
  type Auto = ReturnType<typeof SprintDetection.detect> & Partial<Pick<Timed, 'steps' | 'mean'>> & { geometry?: Shape };
  type Timed = ReturnType<typeof SprintTiming.measure>;
  type Run = Timed & {
    clip?: number[]; samples?: number[]; geometry?: Shape; auto?: Auto; algo?: number;
    // Results of earlier versions, newest first. The drawing of the joints is only kept for the newest one.
    before?: Omit<Run, 'before' | 'samples'>[];
  };
  // What the model saw of the video, kept on this device. See sprintRaw.
  type Stored = { raw: unknown[]; w: number; h: number; key: number[]; clip: Clip };

  function detect(frames: Parameters<typeof SprintDetection.detect>[0], w: number, h: number, clip: Clip, fps: number) {
    const found = SprintDetection.detect(frames, w, h, fps);
    // Next to a hole in the recording the event can be anywhere inside it.
    const hole = (m: number | null) => m != null && (clip.gaps.includes(m - 1) || clip.gaps.includes(m));
    return { ...found, scores: found.scores.map((s, n) => (s != null && hole(found.marks[n]) ? Math.min(s, 55) : s)) };
  }

  // The automatic result with its own numbers, to tell the coach's changes from it. An incomplete one has
  // none. Never use corrected frames to fill it in or score it against the reference.
  function original(clip: Clip, run: Timed, auto: Auto, poses: Parameters<typeof SprintGeometry.measure>[1], dir: number, points: number[], at?: number[]): Auto {
    if (auto.foot === null || auto.marks.slice(0, 8).some((m) => m == null)) return auto;
    const timed = SprintTiming.measure(clip, { ...run, confirmed: true, foot: auto.foot as 0 | 1, marks: auto.marks });
    return { ...auto, steps: timed.steps, mean: timed.mean, geometry: SprintGeometry.measure(timed, poses, dir, points, [], [], at) };
  }

  const missing = 'Ham veri bu cihazda yok. Yeniden hesaplamak için videoyu yeni bir denemede tekrar analiz et.';
  function renew(run: Run, stored?: Stored): Run {
    const g = run.geometry;
    if (!g || !stored || stored.key.join() !== run.clip?.join()) throw Error(missing);
    const { raw, w, h, clip } = stored,
      { frames } = SprintMath.track(raw, w, h),
      poses = SprintDetection.smooth(frames, SprintDetection.quality(frames, w, h, run.fps), run.fps);
    const old = run.auto,
      auto = old && detect(frames, w, h, clip, run.fps);
    // A mark says which step it is only together with the others, so one moved by the coach keeps them all.
    const own = !auto || run.foot !== old!.foot || run.marks.some((m, n) => m !== old!.marks[n]);
    const timed = SprintTiming.measure(clip, { ...run, confirmed: true, ...(!own && { foot: auto.foot as 0 | 1, marks: auto.marks }) });
    const fixes = Array.from({ length: (g.fixes || []).length / 4 }, (_, n) => {
      const [i, k, x, y] = g.fixes!.slice(4 * n, 4 * n + 4);
      return { i, k, x, y };
    });
    const { before = [], samples, ...last } = run;
    return {
      ...last, ...timed, algo: SprintDetection.version,
      geometry: SprintGeometry.measure(timed, poses, g.dir, g.points, g.flips, fixes, g.tape),
      samples: SprintGeometry.pack(timed, poses),
      ...(auto && { auto: original(clip, timed, auto, poses, g.dir, old!.geometry?.points || [], old!.geometry?.tape) }),
      before: [last, ...before],
    };
  }
  return { detect, original, renew };
})();
