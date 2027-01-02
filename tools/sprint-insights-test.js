const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readPart } = require('../assemble');
const I = new Function(readPart('app/409-sprint-insights.ts') + ';return SprintInsights')();
const date = '2026-09-15';
const trial = (patch = {}) => {
  const step = { contact: 140, flight: 60, hz: 5 };
  const angles = { trunk: 10, extension: 156, shin: 14, landing: 0.2, length: 1.1, ratio: 1.17 };
  return {
    mean: step,
    steps: [step, step, step, step],
    geometry: { mean: angles, steps: [angles, angles, angles, angles], scores: Array(9).fill(92), flips: [] },
    t5: null,
    t10: 1.9,
    foot: 0,
    fps: 240,
    marks: [0, 30, 45, 75, 95, 125, 148, 178, 195],
    ...patch,
  };
};
const athlete = (id = 'me', create = () => trial(), ageCategory = 'U18') => ({
  id,
  ageCategory,
  tests: [{ date, sprintAccel: { v: 1, trials: { 1: create(0), 2: create(1), 3: create(2) } } }],
});
const card = (a, settings = {}, team = [], pain = false) =>
  I.evaluate(a, team, date, settings, { pain, ready: 4 });
const previous = (a, make) => {
  a.tests.push({ ...athlete('was', make).tests[0], date: '2026-07-01' });
  return a;
};
test('seven primary rows and no invented comparisons or targets', () => {
  const a = athlete();
  assert.equal(I.primary.length, 7);
  assert.deepEqual(card(a).gates, ['t10'], 'a distance nobody measured has no row');
  assert.equal(card(a).rows.contact.priority, null);
  assert.equal(card(a).rows.trunk.color, 'grey');
  assert.equal(card(a).rows.ratio.trend, '');
  assert.deepEqual(card(a).checks, []);
  assert.equal(card(a, { shinMin: 10, shinMax: 15 }).rows.shin.color, 'green');
  assert.equal(card(a, { shinMin: 16, shinMax: 20 }).rows.shin.zone, -1);
  assert.equal(card(a, { shinMin: 16 }).rows.shin.zone, null);
  assert.equal(I.number(' '), null);
  assert.equal(I.number('0,15'), 0.15);
});
test('change must strictly exceed sample SD and one frame, with unit conversion', () => {
  const compare = (dt) => card(previous(athlete(), () => trial({ t10: 1.9 + dt }))).rows.t10;
  assert.equal(compare(1 / 240).trend, 'Değişmedi');
  assert.equal(compare(0.0042).trend, 'Gelişti');
  assert.equal(compare(-0.005).trend, 'Geriledi');
  const a = previous(athlete(), (i) => trial({ t10: [1.8, 1.95, 2.1][i], mean: { hz: 5.04, contact: 147 } }));
  const r = card(a).rows;
  assert.equal(r.t10.trend, 'Değişmedi');
  assert.equal(r.hz.trend, 'Değişmedi');
  assert.equal(r.contact.trend, 'Gelişti');
  delete a.tests[0].sprintAccel.trials[3];
  assert.equal(card(a).rows.contact.trend, '');
  assert.equal(card(a).rows.contact.side, null);
});
test('photocell rows follow the distances the coach chose, old trials included', () => {
  const at = (...list) => () => trial({ t5: undefined, t10: undefined, gates: list.map(([m, s]) => ({ m, s })) });
  const none = card(athlete('x', at()));
  assert.deepEqual(none.gates, []);
  assert.equal(none.rows.contact.x, 140, 'video metrics need no distance');
  const now = card(previous(athlete('x', at([20, 3.1], [10, 1.8], [7.5, null])), () => trial()));
  assert.deepEqual(now.gates, ['t7.5', 't10', 't20']);
  assert.equal(now.rows.t10.trend, 'Gelişti', 'an old 0–10 m is the same distance');
  assert.equal(now.rows.t20.x, 3.1);
  assert.equal(now.rows.t20.delta, null, 'never compared with another distance');
  assert.equal(now.rows['t7.5'].x, null);
  assert.equal(now.rows.t20.confidence, 'Fotosel');
  assert.deepEqual(I.times(trial({ t5: 1.1 })), [{ m: 5, s: 1.1 }, { m: 10, s: 1.9 }]);
});
test('team ranks depend on at least eight different athletes with valid data in the same group', () => {
  const a = athlete(),
    peers = Array.from({ length: 7 }, (_, i) =>
      athlete('p' + i, () => trial({ t10: 1.75, mean: { contact: 122, hz: 4 } }), 'U16'),
    );
  assert.equal(
    card(a, {}, [...peers.slice(1), peers[1], athlete('adult', undefined, 'Senior')]).rows.t10.priority,
    null,
  );
  const r = card(a, {}, [a, ...peers]).rows;
  assert.equal(r.contact.priority, true);
  assert.equal(r.hz.priority, false);
  assert.equal(r.t10.peers, 8);
  assert.equal(r.ratio.priority, false);
  assert.equal(r.t5, undefined);
  assert.equal(card({ ...a, ageCategory: '' }, {}, peers).rows.contact.priority, null);
});
test('rules use actual screens, health, and thresholds. At most two checks, no jumping with pain', () => {
  const a = athlete();
  a.tests.push({
    date: '2026-06-01',
    ankleDF: { right: '36', left: '34,5' },
    ohs: { score: '1' },
    fms: { aslr: { right: 3, left: 2 } },
  });
  a.tests.push({ date: '2027-01-01', ankleDF: { right: 39 } });
  const config = {
    contactMax: 130,
    landingMin: -0.1,
    landingMax: 0.1,
    extensionMin: 160,
    extensionMax: 180,
    trunkMin: 15,
    trunkMax: 30,
  };
  const r = card(a, config);
  assert.deepEqual(r.screen, { df: 34.5, ohs: 1, aslr: 2 });
  assert.equal(r.checks.length, 2);
  assert.match(r.checks[0].title, /dorsifleksiyon/);
  assert.match(r.checks[1].title, /önünde/);
  assert.equal(card(a, { contactMax: 130, df: 34.5 }).checks.length, 0);
  const posture = card(a, { trunkMin: 15, trunkMax: 30, extensionMin: 160, extensionMax: 180 });
  assert.match(posture.checks[0].title, /erken/);
  assert.match(posture.checks[1].title, /ekstansiyonu/);
  assert.equal(card(a, { ratioMin: 1.4 }).checks.length, 0);
  const short = { ratioMin: 1.4, hzMin: 4 };
  assert.match(card(a, short).checks[0].work, /atlama/);
  assert.equal(card(a, short, [], true).checks[0].work, 'Önce değerlendir');
});
test('a joint moved by hand marks the angles of that moment, not the times or other moments', () => {
  const auto = { foot: 0, marks: trial().marks, scores: Array(9).fill(95) };
  const rows = (fixes) => {
    const t = trial({ auto });
    return card(athlete('x', () => ({ ...t, geometry: { ...t.geometry, ...(fixes && { fixes }) } }))).rows;
  };
  assert.equal(rows().trunk.confidence, '92/100');
  // Frame 45 is the second touchdown. The joint number 30 must not be read as the frame of the first toe-off.
  const r = rows([45, 30, 30, 125]);
  assert.equal(r.trunk.confidence, 'Elle');
  assert.equal(r.shin.confidence, 'Elle');
  assert.equal(r.extension.confidence, '92/100');
  assert.equal(r.contact.confidence, '95/100');
});
test('comparing days marked in different ways is pointed out', () => {
  const auto = { foot: 0, marks: trial().marks, scores: Array(9).fill(95) };
  const model = () => trial({ auto });
  const pair = (now, was) => card(previous(athlete('x', now), was)).methods;
  assert.equal(card(athlete('x', model)).methods, null, 'nothing to compare with');
  assert.equal(pair(model, model), null);
  assert.equal(pair(() => trial(), () => trial()), null);
  assert.deepEqual(pair(() => trial(), model), ['elle', 'otomatik']);
  assert.deepEqual(pair(model, (i) => trial(i ? { auto } : {})), ['otomatik', 'karışık']);
});
test('two out of three same-direction asymmetries count, low fps only yields low-confidence angles', () => {
  const a = athlete('x', (i) =>
    trial({ steps: [100, i === 2 ? 80 : 120, 100, i === 2 ? 80 : 120].map((contact) => ({ contact })) }),
  );
  const r = card(a, { asymPct: 10 });
  assert.equal(r.rows.contact.side.consistent, true);
  assert.equal(r.rows.contact.side.left, 100);
  assert.equal(r.rows.contact.side.right, 320 / 3);
  assert.equal(r.checks.length, 1);
  assert.equal(card(a).checks.length, 0);
  const slow = card(athlete('x', () => trial({ fps: 60 }))).rows;
  assert.equal(slow.contact.x, null);
  assert.equal(slow.ratio.x, null);
  assert.equal(slow.shin.confidence, 'Düşük');
});

test('two calculations behind one comparison are named, one alone is not', () => {
  const first = card(previous(athlete(), () => trial()));
  assert.equal(first.versions, null, 'trials without a version are from version 1');
  assert.equal(card(previous(athlete('me', () => trial({ algo: 1 })), () => trial())).versions, null);
  assert.deepEqual(card(previous(athlete('me', () => trial({ algo: 2 })), () => trial())).versions, [[2], [1]]);
  // Trials of the same day, one calculated again.
  assert.deepEqual(card(athlete('me', (n) => trial({ algo: n ? 1 : 2 }))).versions, [[1, 2], []]);
  // Marked by hand only: no calculation found anything in it.
  const hand = () => trial({ geometry: undefined });
  assert.equal(I.version(hand()), null);
  assert.equal(card(previous(athlete('me', () => trial({ algo: 2 })), hand)).versions, null);
  const team = (algo) => [athlete('a', () => trial({ algo })), athlete('b', () => trial({ algo }))];
  assert.equal(card(athlete('me', () => trial({ algo: 2 })), {}, team(1)).otherVersions, true);
  assert.equal(card(athlete('me', () => trial({ algo: 2 })), {}, team(2)).otherVersions, false);
});
