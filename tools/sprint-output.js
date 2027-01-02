// What the coach gets to see for the joints of a video: the app's own code (src/app/409-sprint-*), without a screen.
// Used by sprint-bench.js (made-up runs) and sprint-field.js (number files of real videos).
const app = require('../assemble');
const PARTS = ['config.jsx', 'math.jsx', 'timing.ts', 'detection.ts', 'geometry.ts', 'run.ts', 'analysis.ts'];
const LEG = ['ankle', 'knee', 'hip', 'trunk', 'shin'], ARM = ['shoulder', 'elbow'];
module.exports = (readPart = app.readPart) => {
const code = PARTS.map((n) => readPart('app/409-sprint-' + n)).join('\n');
const { A, D, G, R, T, M, CFG } = new Function(code + ';return {A:SprintAnalysis,D:SprintDetection,G:SprintGeometry,R:SprintRun,T:SprintTiming,M:SprintMath,CFG:SPRINT_CFG}')();
// Made-up runs have no times of their own, their frames are even.
const clipOf = (s) => s.clip || T.timeline(s.raw.map((_, i) => i * 100), s.fps * 100);

// Full video analysis: events and angles as SprintVideoReview shows them, with its own yellow marks.
function video(s) {
  const { analysis: a } = A.start({ raw: s.raw, w: s.w, h: s.h, key: [1, 2, 3, 4] }, clipOf(s), s.fps);
  const open = (i) => { const d = A.doubts(A.body(a, i)); return d.low.length + d.missing.length > 0; };
  const events = a.events.map((e) => ({ i: e.i, foot: e.foot, on: e.on, warned: (e.score != null && e.score < D.low) || !!e.check || open(e.i) }));
  const m = A.measure(a), angles = [];
  for (const step of m.steps) step.frames.forEach((i, n) => step.angles[n] && [...LEG, ...ARM].forEach((key) =>
    step.angles[n][key].forEach((r, side) => angles.push({ i, key, side, v: r && r.v, warned: !!r?.low }))));
  return { a, events, angles, contact: m.steps.map((x) => [x.frames[0], x.contact]) };
}
// First four steps: nine frames and the seven angles of the card.
function card(s) {
  const { frames } = M.track(s.raw, s.w, s.h);
  let auto, size, dir;
  try {
    size = D.quality(frames, s.w, s.h, s.fps);
    dir = G.direction(frames, s.w);
    auto = R.detect(frames, s.w, s.h, clipOf(s), s.fps);
  } catch { /* The screen stops with a message. */ }
  if (!auto || !dir || auto.foot == null) return { marks: Array(9).fill(null), foot: null, warned: [], angles: [] };
  const poses = D.smooth(frames, size, s.fps);
  const g = G.measure({ marks: auto.marks, foot: auto.foot, legCm: 90, fps: s.fps }, poses, dir, [], []);
  const suspect = (n) => (auto.scores[n] != null && auto.scores[n] < D.low) || !!poses[auto.marks[n]]?.swap || !!poses[auto.marks[n]]?.overlap;
  const angles = [];
  for (const [n, k, key] of [0, 1, 2, 3].flatMap((j) => [[2 * j, 'trunk', 'trunk'], [2 * j, 'shin', 'shin'], [2 * j, 'knee', 'knee'],
    [2 * j + 1, 'trunkTO', 'trunk'], [2 * j + 1, 'extension', 'hip'], [2 * j + 1, 'kneeTO', 'knee'], [2 * j + 1, 'spread', 'spread']])) {
    const i = auto.marks[n], step = n >> 1;
    if (i != null) angles.push({ i, key, side: ['trunk', 'spread'].includes(key) ? 0 : (auto.foot + step) % 2, v: g.steps[step][k], warned: suspect(n) || !(g.scores[n] >= D.low) });
  }
  return { marks: auto.marks, foot: auto.foot, warned: auto.marks.map((_, n) => suspect(n)), angles };
}

return { code, video, card, A, D, G, R, T, M, CFG, LEG, ARM };
};
