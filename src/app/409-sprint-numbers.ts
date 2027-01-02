// The number file: what a later calculation needs to be tried on a video without the video. It holds joints,
// frame times, capture rate, picture size and the coach's blind marks. No picture, name, date or file key.
const SprintNumbers = (() => {
  type Blind = { clip: number[]; foot: number; marks: number[] };
  type Trial = Parameters<typeof SprintDetection.validation>[0][number] & { id: string };
  type Stored = { raw: { people: number[][][] }[]; w: number; h: number; key: number[]; clip: { clock: number[] } };

  // Videos marked without seeing the model. The same file marked again is one video with two sets of marks.
  function videos(trials: Trial[]) {
    const all = new Map<string, { key: string; label: string; ids: string[]; fps: number; blind: Blind[] }>();
    for (const t of trials) {
      if (!SprintDetection.blind(t)) continue;
      const r = t.reference!,
        key = r.clip.join();
      const v = all.get(key) || { key, label: t.label || '', ids: [], fps: t.fps, blind: [] };
      v.ids.push(t.id);
      v.blind.push(r);
      all.set(key, v);
    }
    return [...all.values()];
  }
  // The calculation rounds joints to a quarter of a pixel. A coarser file could tip one to the next quarter.
  const round = (x: number, n: number) => Math.round(x * n) / n;
  function pack(video: ReturnType<typeof videos>[number], { raw, w, h, clip }: Stored) {
    return {
      fps: video.fps, w, h,
      // Seconds since the first frame, at the capture rate.
      times: clip.clock.map((c) => round(c / video.fps, 1e6)),
      // Every frame: nobody or up to three unnamed people, each as 33 times x, y, visibility.
      people: raw.map((f) => f.people.map((p) => p.flatMap(([x, y, v]) => [round(x, 1e6), round(y, 1e6), round(v, 1e4)]))),
      marks: video.blind.map(({ foot, marks }) => ({ foot, frames: marks })),
    };
  }
  const file = (list: ReturnType<typeof pack>[]) => JSON.stringify({ v: 1, videos: list });
  return { videos, pack, file };
})();
