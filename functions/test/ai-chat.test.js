const assert = require('node:assert/strict');
const { section, ta, t } = require('./harness');
const { buildGenerationConfig } = require('../ai/gemini');
const { handle } = require('../ai/proxy');
const C = require('../ai/config');

section('Asistan Koç · hızlı sohbet');
const model = 'gemini-2.5-flash';
ta('Hızlı sohbet ayarı mevcut bağlantı üzerinden modele gider, kota bir kez işlenir', async () => {
  let count = 0;
  const db = { collection: () => ({ doc: () => ({}) }), runTransaction: fn => fn({
    get: async () => ({ exists: false }), set: () => count++,
  }) };
  const gemini = { generate: async request => {
    assert.equal(request.generation.quickChat, true);
    return { text: 'Merhaba' };
  } };
  const reply = await handle({ op: 'generate', model, generation: { quickChat: true } },
    { uid: 'u' }, { db, apiKey: 'fake', gemini, hasAccess: async () => true });
  assert.equal(reply.text, 'Merhaba');
  assert.equal(count, 1);
});
t('Hızlı ayar sadece uygun Flash modellerini etkiler', () => {
  assert.equal(buildGenerationConfig(model, {}).thinkingConfig, undefined);
  assert.equal(buildGenerationConfig('gemini-3-flash-preview', { quickChat: true }).thinkingConfig.thinkingLevel, 'minimal');
  assert.equal(buildGenerationConfig('gemini-2.5-pro', { quickChat: true }).thinkingConfig, undefined);
});
ta('Sohbet de oturum, abonelik ve kota denetimlerinden geçer', async () => {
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
