// Artificial sprinter for tools/sprint-bench.js. A 3D body runs over a known ground and a pinhole camera
// looks at it, so every joint, angle, touchdown and toe-off is known. The output has the shape of the
// pose model's own ({ t, people }). Nothing here comes from a real athlete.
//
// Metres and seconds, X forward, Y up, Z to the right of the runner. One seed gives one athlete, one run
// and one noise. A condition only adds its own fault, the run and the base noise of a seed stay the same.
const rad = Math.PI / 180;

// Independent streams per purpose: adding a draw to one of them does not change the others.
function stream(seed, name) {
  let h = 2166136261;
  for (const c of seed + '/' + name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const next = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < 4; i++) next();
  return {
    next,
    range: (a, b) => a + (b - a) * next(),
    int: (a, b) => a + Math.floor((b - a + 1) * next()),
    sign: () => (next() < 0.5 ? -1 : 1),
    normal: () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()),
  };
}

// All numbers below are working assumptions until number files of real videos exist.
const SIM = {
  w: 1280, h: 720,
  // Width of the picture at the runner (m), horizontal view angle (degrees), camera height (m).
  near: { width: 7.6, aim: 2.6, view: 65, height: 1 },
  far: { width: 18, aim: 9, view: 65, height: 1 },
  // Errors in torso lengths: white per frame, slow with a memory of `memory` seconds, single-frame jumps.
  noise: { base: { white: 0.006, slow: 0.012, jump: 0.002 }, shaky: { white: 0.015, slow: 0.03, jump: 0.005 }, memory: 0.05 },
  // Toe: speed before touchdown (m/s) and acceleration after toe-off (m/s2).
  toe: { down: [1.5, 3.5], up: [80, 200] },
};

const J = { head: 0, shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 };
const mix = (a, b, s) => a + (b - a) * s;
const ease = (s) => s * s * (3 - 2 * s);

// Contacts of the run: foot 0 left, 1 right. The first ones of a start are the feet of the stance.
function plan(seed, scene) {
  const r = stream(seed, 'runner'),
    first = r.int(0, 1),
    size = r.range(0.94, 1.06),
    vary = (v, p) => v * (1 + r.range(-p, p));
  const body = {
    size, thigh: 0.43 * size, shank: 0.43 * size, foot: 0.17 * size, trunk: 0.5 * size, upper: 0.3 * size, fore: 0.27 * size,
    down: r.range(...SIM.toe.down), up: r.range(...SIM.toe.up), lift: r.range(0.3, 0.45), swing: r.range(-3, 3),
  };
  const steps = [],
    start = scene === 'near';
  let t, speed;
  if (start) {
    const contact = [0.175, 0.16, 0.15, 0.142, 0.136, 0.13],
      flight = [0.05, 0.062, 0.072, 0.08, 0.086, 0.09];
    t = 0.3 + 0.34 + vary(0.05, 0.1);
    contact.forEach((c, n) => {
      const on = t, off = on + vary(c, 0.06);
      steps.push({ foot: (first + n) % 2, on, off });
      t = off + vary(flight[n], 0.1);
    });
    const top = vary(8, 0.06), rise = vary(1.15, 0.08);
    speed = (u) => (u < 0.3 ? 0 : top * (1 - Math.exp(-(u - 0.3) / rise)) * Math.min(1, (u - 0.3) / 0.08));
  } else {
    t = -0.2;
    for (let n = 0; n < 13; n++) {
      const on = t, off = on + vary(0.11, 0.05);
      steps.push({ foot: (first + n) % 2, on, off });
      t = off + vary(0.122, 0.06);
    }
    const v = vary(8.2, 0.06);
    speed = () => v;
  }
  return { first, body, steps, start, speed, end: t };
}

// Joints of the run at any time, before the camera.
function runner(seed, scene, slope) {
  const { body, steps, start, speed, end, first } = plan(seed, scene);
  const ground = (x) => Math.tan(slope * rad) * (x - SIM[scene].aim);
  // Hip path, integrated once on a fine grid.
  const dt = 1 / 2000, path = [start ? 0 : -1.2];
  for (let n = 1; n <= (end + 0.6) / dt; n++) path.push(path[n - 1] + dt * speed(n * dt));
  const hipX = (t) => {
    const n = Math.max(0, t / dt), i = Math.min(path.length - 2, Math.floor(n));
    return t < 0 ? path[0] + t * speed(0) : mix(path[i], path[i + 1], n - i);
  };
  const phase = (t) => (start ? Math.min(1, Math.max(0, (t - 0.64) / 1.3)) : 1);
  // Toe position of every contact: ahead of the hip at touchdown, more so as the runner comes up.
  const reach = (n) => (start ? [0.06, 0.13, 0.19, 0.23, 0.26, 0.28][n] : 0.3) * body.size;
  const own = [[], []];
  if (start) {
    own[first].push({ on: -1, off: 0.3 + 0.13, x: -0.22 });
    own[1 - first].push({ on: -1, off: 0.3 + 0.34, x: 0.16 });
  }
  steps.forEach((s, n) => own[s.foot].push({ ...s, x: hipX(s.on) + reach(n) }));
  const height = (t) => body.size * (mix(0.8, start ? 0.885 : 0.93, phase(t)) + 0.012 * Math.cos(2 * Math.PI * 4.3 * t));

  // Toe point and pitch of the foot (ankle above the toe, degrees from the ground).
  function foot(k, t) {
    const list = own[k];
    let n = -1;
    while (n + 1 < list.length && list[n + 1].on <= t) n++;
    const here = list[Math.max(0, n)];
    if (n < 0 || t < here.off) {
      const s = n < 0 ? 0 : here.on < 0 ? Math.max(0, 1 - (here.off - t) / 0.13) : (t - here.on) / (here.off - here.on);
      const pitch = s < 0.5 ? mix(35, 28, ease(2 * s)) : mix(28, 75, ease(2 * s - 1));
      return { x: here.x, y: 0, pitch, down: true };
    }
    const next = list[n + 1] || { on: here.off + 0.32, x: hipX(here.off + 0.32) + reach(steps.length - 1) };
    const T = next.on - here.off, u = t - here.off, s = u / T, d = next.x - here.x;
    const H = body.lift * (start ? mix(0.7, 1, phase(t)) : 1.15);
    const up = H * (1 - Math.exp((-0.5 * body.up * u * u) / H)),
      low = H * (1 - Math.exp((-body.down * (T - u)) / H));
    // Hermite: leaves the ground at rest, still moves forward at 1.5 m/s when it lands.
    const x = here.x + d * (s * s * (3 - 2 * s)) + 1.5 * T * (s * s * s - s * s);
    return { x, y: (up * low) / H, pitch: mix(75, 35, ease(s)) + 20 * Math.sin(Math.PI * s), down: false };
  }

  return {
    steps, body, end,
    at(t) {
      const P = {}, hx = hipX(t), hy = ground(hx) + height(t);
      const lean = (start ? mix(44, 17, phase(t)) : 9) + body.swing + 1.5 * Math.sin(2 * Math.PI * 4.3 * t);
      const beat = Math.cos(Math.PI * 4.3 * (t - steps[0].on)) * (steps[0].foot ? -1 : 1) * (start ? Math.min(1, Math.max(0, (t - 0.3) / 0.2)) : 1);
      const cx = hx + body.trunk * Math.sin(lean * rad), cy = hy + body.trunk * Math.cos(lean * rad);
      P[J.head] = [hx + 1.45 * body.trunk * Math.sin(lean * rad), hy + 1.45 * body.trunk * Math.cos(lean * rad), 0];
      for (const k of [0, 1]) {
        const z = k ? 1 : -1;
        // Pelvis and shoulders turn against each other.
        const hip = [hx - 0.02 * z * beat, hy, 0.09 * z], chest = [cx + 0.05 * z * beat, cy, 0.18 * z];
        const f = foot(k, t), floor = ground(f.x) + 0.02;
        const toe = [f.x, floor + f.y, 0.07 * z];
        const from = (d, a) => [toe[0] - d * Math.cos((a + slope) * rad), toe[1] + d * Math.sin((a + slope) * rad), 0.07 * z];
        let ankle = from(body.foot, f.pitch);
        // The leg cannot be longer than its bones: the heel comes up instead.
        const most = 0.992 * (body.thigh + body.shank), far = Math.hypot(ankle[0] - hip[0], ankle[1] - hip[1]);
        if (far > most) ankle = [hip[0] + ((ankle[0] - hip[0]) * most) / far, hip[1] + ((ankle[1] - hip[1]) * most) / far, ankle[2]];
        const heelAngle = Math.atan2(ankle[1] - toe[1], toe[0] - ankle[0]) / rad - 20;
        const heel = [toe[0] - 0.21 * body.size * Math.cos(heelAngle * rad), toe[1] + 0.21 * body.size * Math.sin(heelAngle * rad), 0.07 * z];
        // Two bones of equal length, the knee points forward.
        const ax = ankle[0] - hip[0], ay = ankle[1] - hip[1], a = Math.hypot(ax, ay) || 1e-6;
        const bend = Math.sqrt(Math.max(0, body.thigh ** 2 - (a / 2) ** 2));
        const knee = [hip[0] + ax / 2 - (ay / a) * bend, hip[1] + ay / 2 + (ax / a) * bend, 0.08 * z];
        // Arms swing against the legs.
        const arm = (lean + 180 + 42 * z * beat) * rad, bendArm = 88 + 12 * z * beat;
        const elbow = [chest[0] + body.upper * Math.sin(arm), chest[1] + body.upper * Math.cos(arm), 0.24 * z];
        const fore = arm - (180 - bendArm) * rad;
        const wrist = [elbow[0] + body.fore * Math.sin(fore), elbow[1] + body.fore * Math.cos(fore), 0.2 * z];
        Object.entries({ shoulder: chest, elbow, wrist, hip, knee, ankle, heel, toe }).forEach(([n, p]) => (P[J[n] + k] = p));
      }
      return P;
    },
  };
}

// The seven angles of SprintAnalysis, read from the body itself instead of a picture.
function trueAngles(P) {
  const inner = (a, b, c) => {
    const [ux, uy, vx, vy] = [a[0] - b[0], a[1] - b[1], c[0] - b[0], c[1] - b[1]];
    return Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / Math.hypot(ux, uy) / Math.hypot(vx, vy)))) / rad;
  };
  const lean = (low, high) => Math.atan2(high[0] - low[0], high[1] - low[1]) / rad;
  const mid = (k) => [(P[k][0] + P[k + 1][0]) / 2, (P[k][1] + P[k + 1][1]) / 2];
  const both = (fn) => [fn(0), fn(1)];
  return {
    ankle: both((s) => inner(P[25 + s], P[27 + s], P[31 + s])),
    knee: both((s) => inner(P[23 + s], P[25 + s], P[27 + s])),
    hip: both((s) => inner(P[11 + s], P[23 + s], P[25 + s])),
    trunk: [lean(mid(23), mid(11))],
    shin: both((s) => lean(P[27 + s], P[25 + s])),
    shoulder: both((s) => inner(P[23 + s], P[11 + s], P[13 + s])),
    elbow: both((s) => inner(P[11 + s], P[13 + s], P[15 + s])),
    // Between the thighs, as the four-step card measures it.
    spread: [(() => {
      const [a, b] = [0, 1].map((s) => Math.atan2(P[25 + s][0] - P[23 + s][0], P[23 + s][1] - P[25 + s][1]) / rad);
      return Math.abs(a - b);
    })()],
  };
}

function camera(scene, { roll = 0, yaw = 0 }, side) {
  const { width, aim, view, height } = SIM[scene],
    f = SIM.w / 2 / Math.tan((view / 2) * rad), D = (width * f) / SIM.w;
  // From the right side of the runner the run goes left to right in the picture, from the left side right to left.
  const a = yaw * rad, c = [aim + D * Math.sin(a), height, side * D * Math.cos(a)];
  const ahead = [-Math.sin(a), 0, -side * Math.cos(a)], right = [side * Math.cos(a), 0, -Math.sin(a)];
  const [cr, sr] = [Math.cos(roll * rad), Math.sin(roll * rad)];
  return (p) => {
    const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
    const z = d[0] * ahead[0] + d[2] * ahead[2],
      x = (f * (d[0] * right[0] + d[2] * right[2])) / z, y = (-f * d[1]) / z;
    return [SIM.w / 2 + cr * x - sr * y, SIM.h / 2 + sr * x + cr * y];
  };
}

const joints = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
// `roll`, `yaw`, `slope` in degrees with a random sign, `shaky` picks the strong noise, `cross` and `sudden`
// count the episodes in which the legs are mixed up, `drift` those in which one joint sits somewhere else.
function simulate(seed, scene, fps, { roll = 0, yaw = 0, slope = 0, shaky = false, cross = 0, sudden = 0, drift = 0 } = {}) {
  const pick = stream(seed, 'camera'), side = pick.sign(),
    tilt = { roll: roll * pick.sign(), yaw: yaw * pick.sign() }, hill = slope * pick.sign();
  const run = runner(seed, scene, hill), look = camera(scene, tilt, side);
  const offset = pick.range(0, 1) / fps, count = Math.floor((run.end + 0.12) * fps);
  const times = Array.from({ length: count }, (_, i) => offset + i / fps);
  const bodies = times.map(run.at), seen = bodies.map((P) => Object.fromEntries(joints.map((k) => [k, look(P[k])])));
  const inside = ([x, y]) => x > 0 && x < SIM.w && y > 0 && y < SIM.h;
  const torso = seen.map((p) => Math.hypot((p[11][0] + p[12][0] - p[23][0] - p[24][0]) / 2, (p[11][1] + p[12][1] - p[23][1] - p[24][1]) / 2));

  // Noise of every joint. The far side is less certain, most of all where the near leg covers it.
  const level = SIM.noise[shaky ? 'shaky' : 'base'], keep = Math.exp(-1 / (SIM.noise.memory * fps)), near = side > 0 ? 1 : 0;
  const out = seen.map(() => Array.from({ length: 33 }, () => [0, 0, 0]));
  for (const k of joints) {
    const n = stream(seed, 'noise' + k), far = k >= 11 && (1 - (k % 2)) !== near, more = far ? 1.4 : 1;
    let slow = [n.normal(), n.normal()], mood = n.normal();
    seen.forEach((p, i) => {
      slow = slow.map((v) => keep * v + Math.sqrt(1 - keep * keep) * n.normal());
      mood = keep * mood + Math.sqrt(1 - keep * keep) * n.normal();
      const jump = n.next() < level.jump, angle = n.range(0, 2 * Math.PI), push = jump ? n.range(0.25, 0.7) : (n.next(), 0);
      const other = k >= 23 ? k + (k % 2 ? 1 : -1) : null,
        hidden = far && other ? Math.max(0, 1 - Math.hypot(p[k][0] - p[other][0], p[k][1] - p[other][1]) / (0.25 * torso[i])) : 0;
      const e = [0, 1].map((c) => torso[i] * (more * (level.white * n.normal() + level.slow * slow[c]) * (1 + hidden) + push * (c ? Math.sin(angle) : Math.cos(angle))));
      const base = k === 0 || k < 23 ? 0.985 : k >= 27 ? 0.955 : 0.975;
      const sight = Math.max(0.05, Math.min(0.999, base - (far ? 0.05 : 0) - 0.3 * hidden * hidden - Math.abs(mood) * (far ? 0.03 : 0.012)));
      out[i][k] = [p[k][0] + e[0], p[k][1] + e[1], sight];
    });
  }
  // The other landmarks are not used, but the model returns them.
  out.forEach((p) => p.forEach((q, k) => !joints.includes(k) && (p[k] = [p[0][0], p[0][1], 0.9])));

  const visible = seen.map((p) => inside(p[23]) && inside(p[24]));
  const from = visible.indexOf(true), to = visible.lastIndexOf(true);
  // First frame on the ground and first frame in the air. Counted where the foot is in the picture around it.
  const clear = ({ i, foot }) => {
    const room = Math.round(0.06 * fps);
    return i - room >= from && i + room <= to && seen.slice(i - room, i + room + 1).every((p) => inside(p[29 + foot]) && inside(p[31 + foot]));
  };
  const every = run.steps.flatMap(({ foot, on, off }) => [[on, true], [off, false]].map(([t, landing]) => ({ i: Math.ceil((t - offset) * fps - 1e-9), foot, on: landing })))
    .sort((a, b) => a.i - b.i);
  // `edge`: at the border of the picture, neither asked for nor held against the detector.
  const events = every.filter(clear), edge = every.filter((e) => !clear(e));

  const faults = stream(seed, 'faults'), swapped = new Uint8Array(count), moved = [];
  if (cross || sudden) {
    const gap = (i) => (seen[i][27][0] - seen[i][28][0]) * side, a = events[0]?.i ?? from, b = events[events.length - 1]?.i ?? to;
    const meet = [];
    for (let i = a; i < b; i++) if (gap(i) * gap(i + 1) < 0) meet.push(i + 1);
    for (let n = 0; n < cross && meet.length > 2; n++) {
      const s = faults.int(0, meet.length - 2), e = faults.next() < 0.3 ? to + 1 : meet[Math.min(meet.length - 1, s + faults.int(1, 2))];
      for (let i = meet[s]; i < e; i++) swapped[i] ^= 1;
    }
    for (let n = 0; n < sudden; n++) {
      const s = faults.int(a, Math.max(a, b - 10)), e = s + Math.round(faults.range(0.03, 0.25) * fps);
      for (let i = s; i < Math.min(e, count); i++) swapped[i] ^= 1;
    }
    out.forEach((p, i) => {
      if (swapped[i]) for (let k = 23; k <= 31; k += 2) [p[k], p[k + 1]] = [p[k + 1], p[k]];
    });
  }
  // A joint that stays in a wrong place for 12 to 50 ms, at a marked moment and with a good visibility.
  for (let n = 0; n < drift && events.length; n++) {
    const e = events[faults.int(0, events.length - 1)], k = [23, 25, 27, 29, 31][faults.int(0, 4)] + (faults.next() < 0.75 ? e.foot : 1 - e.foot);
    const long = Math.max(2, Math.round(faults.range(0.0125, 0.05) * fps)), start = e.i - faults.int(0, long - 1);
    const far = faults.range(0.15, 0.45), angle = faults.range(0, 2 * Math.PI);
    for (let i = Math.max(0, start); i < Math.min(count, start + long); i++) {
      out[i][k][0] += far * torso[i] * Math.cos(angle);
      out[i][k][1] += far * torso[i] * Math.sin(angle);
    }
    moved.push({ k, from: start, to: start + long - 1 });
  }
  const raw = out.map((p, i) => ({
    t: i / fps,
    people: visible[i] ? [p.map((q) => (inside(q) ? q : [q[0], q[1], 0]))] : [],
  }));
  return {
    raw, w: SIM.w, h: SIM.h, fps, dir: side, events, edge, torso, swapped, moved, seen, from, to,
    angles: (i) => trueAngles(bodies[i]), tilt, hill,
  };
}

module.exports = { simulate, stream, SIM, runner };
