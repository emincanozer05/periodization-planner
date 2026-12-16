const assert = require('node:assert/strict');
const { section, ta, t } = require('./harness');
const { generate, buildGenerationConfig } = require('../ai/gemini');
const { handle } = require('../ai/proxy');
const C = require('../ai/config');

section('Asistan Koç · anlık yanıt');
const model = 'gemini-2.5-flash';
const event = (parts, finishReason) => 'data: ' + JSON.stringify({ candidates: [{ content: { parts }, finishReason }] }) + '\r\n\r\n';
const args = { model, apiKey: 'test', messages: [{ role: 'user', content: 'Merhaba' }] };

ta('Türkçe karakterler bölünebilir, düşünce bölümleri gönderilmez, boşluklar korunur', async () => {
  const bytes = Buffer.from(': ping\n\n' + event([{ thought: true, text: 'private' }, { text: 'Gün' }]) +
    event([{ text: ' ışığı' }], 'STOP') + 'data: {"usageMetadata":{"totalTokenCount":8}}\n\n');
  const sent = [];
  const fetchImpl = async (url, options) => {
    assert.ok(url.endsWith(':streamGenerateContent?alt=sse'));
    assert.equal(JSON.parse(options.body).generationConfig.thinkingConfig.thinkingBudget, 0);
    return { ok: true, body: (async function* () {
      for (const byte of bytes) yield Uint8Array.of(byte);
    })() };
  };
  const r = await generate({ ...args, generation: { quickChat: true }, fetchImpl, onText: s => sent.push(s) });
  assert.deepEqual(sent, ['Gün', ' ışığı']);
  assert.equal(r.text, 'Gün ışığı');
  assert.equal(r.usage.totalTokenCount, 8);
});
ta('Kesilmiş ve engellenmiş akışlar başarılı yanıt sayılmaz', async () => {
  for (const [body, code] of [[event([{ text: 'yarım' }]), 'STREAM_INTERRUPTED'], [event([], 'SAFETY'), 'BLOCKED']]) {
    await assert.rejects(generate({ ...args, onText: () => {}, fetchImpl: async () => new Response(body) }), { code });
  }
});
t('Hızlı ayar sadece uygun Flash modellerini etkiler', () => {
  assert.equal(buildGenerationConfig(model, {}).thinkingConfig, undefined);
  assert.equal(buildGenerationConfig('gemini-3-flash-preview', { quickChat: true }).thinkingConfig.thinkingLevel, 'minimal');
  assert.equal(buildGenerationConfig('gemini-2.5-pro', { quickChat: true }).thinkingConfig, undefined);
});
ta('Sohbet de oturum, abonelik ve kota denetimlerinden geçer', async () => {
  const auth = { uid: 'u' }, data = { op: 'generate', model };
  const deps = { apiKey: 'fake', onText: () => {}, hasAccess: async () => false };
  await assert.rejects(handle(data, null, deps), { code: 'UNAUTHENTICATED' });
  await assert.rejects(handle(data, auth, deps), { code: 'SUBSCRIPTION_REQUIRED' });
  deps.hasAccess = async () => true;
  deps.db = { collection: () => ({ doc: () => ({}) }), runTransaction: fn => fn({
    get: async () => ({ exists: true, data: () => ({ proxy: C.PROXY_CALLS_PER_HOUR, proxyWindowStart: Date.now() }) }),
  }) };
  await assert.rejects(handle(data, auth, deps), { code: 'RATE_LIMITED_USER' });
});
