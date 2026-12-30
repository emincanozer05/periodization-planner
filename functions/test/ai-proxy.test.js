const assert = require('node:assert/strict');
const { section, ta } = require('./harness');
const { handle } = require('../ai/proxy');
const C = require('../ai/config');

section('Yapay zekâ kapısı · geminiProxy');
const model = 'gemini-2.5-flash';
ta('Çağrı oturum, abonelik ve kota denetimlerinden geçer', async () => {
  const auth = { uid: 'u' }, data = { op: 'generate', model };
  const deps = { apiKey: 'fake', hasAccess: async () => false };
  await assert.rejects(handle(data, null, deps), { code: 'UNAUTHENTICATED' });
  await assert.rejects(handle(data, auth, deps), { code: 'SUBSCRIPTION_REQUIRED' });
  deps.hasAccess = async () => true;
  deps.db = { collection: () => ({ doc: () => ({}) }), runTransaction: fn => fn({
    get: async () => ({ exists: true, data: () => ({ proxy: C.PROXY_CALLS_PER_HOUR, proxyWindowStart: Date.now() }) }),
  }) };
  await assert.rejects(handle(data, auth, deps), { code: 'RATE_LIMITED_USER' });
});
