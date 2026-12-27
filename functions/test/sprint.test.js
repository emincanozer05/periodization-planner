const assert = require('node:assert/strict');
const { ta, t, section } = require('./harness');
const { budget, inspect } = require('../sprint');
const local = require('./sprint-local');
section('Sprint arşivi');
t('Kota dosya ve bayt sınırlarını ayrı uygular', () => {
  assert.throws(() => budget(null, Number.MAX_SAFE_INTEGER, 1));
  assert.throws(() => budget(null, 1, Number.MAX_SAFE_INTEGER));
  assert.deepEqual(budget({ size: 32, count: 1 }, -32, -1), { size: 0, count: 0 });
});
ta('İmza ve kapsayıcı denetimi', async () => {
  await assert.rejects(inspect(Buffer.alloc(800), 'video/mp4'));
  await assert.rejects(inspect(Buffer.from('1234ftypunsupported codec'), 'video/mp4'));
});
ta('Takım, rol, sporcu ve arşiv izni sunucuda doğrulanır', async () => {
  const { call, store, scope } = local();
  assert.equal((await call({ action: 'list' })).allowed, true);
  for (const action of ['list', 'read', 'put', 'finish', 'watch', 'remove', 'strip']) {
    assert((await call({ action, record: 'sample' }, {}, 'stranger')).error);
    assert((await call({ action, athlete: 'missing', record: 'sample' })).error);
  }
  store.set(scope, {});
  assert.match((await call({ action: 'put', record: 'sample', slot: 'side' })).error, /izin|izni/);
  store.set('workspaces/w/members/u', { role: 'viewer', teams: ['*'] });
  assert((await call({ action: 'remove', record: 'sample' })).error);
  store.set('workspaces/w/members/u', { role: 'coach', teams: ['another'] });
  assert((await call({ action: 'list' })).error);
});
