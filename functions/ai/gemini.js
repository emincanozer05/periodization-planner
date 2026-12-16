/* ═══════════════════════════════════════════════════════════════════════════
   GEMINI REST İSTEMCİSİ — yalnızca sunucuda

   Anahtar bu dosyaya parametre olarak gelir (Secret Manager → process.env) ve
   YALNIZCA `x-goog-api-key` başlığına yazılır: URL'ye, loga, hata metnine ya da
   Firestore'a hiçbir zaman girmez (Madde 17, 20).

   Kullanılan uçlar Gemini API'nin belgelenmiş REST yüzeyi:
     POST /v1beta/models/{id}:generateContent   — üretim (bütçeden düşer)
     POST /v1beta/models/{id}:streamGenerateContent — sohbet
     GET  /v1beta/models                        — model listesi (üretim değil)
     POST /v1beta/cachedContents                — bağlam önbelleği (üretim değil)
   ═══════════════════════════════════════════════════════════════════════════ */
const { classifyHttp, classifyThrown, AiCallError } = require('./errors');

const API = 'https://generativelanguage.googleapis.com/v1beta';

async function readJson(r) {
  try { return await r.json(); } catch (e) { return null; }
}

/* generationConfig'i güvenli sınırlar içinde kurar. Düşünme bütçesi her modele
   gönderiliyor: Gemini düşünme belirteçlerini maxOutputTokens'tan düşüyor ve
   sınırsız bırakılınca uzun bir JSON kapanış parantezine varmadan kesiliyor. */
function buildGenerationConfig(model, gen) {
  const g = gen || {};
  const gc = {
    maxOutputTokens: Math.max(256, Math.min(Number(g.maxOutputTokens) || 8000, 16000)),
    temperature: Number.isFinite(Number(g.temperature)) ? Math.max(0, Math.min(Number(g.temperature), 1.5)) : 0.6,
  };
  if (g.json) gc.responseMimeType = 'application/json';
  // Fast mode applies to short, ordinary chat turns only. Program generation
  // and analysis retain their own settings. Do not guess the generation of aliases.
  if (g.quickChat && /^gemini-3(?:\.\d+)?-flash(?:-|$)/.test(model)) {
    gc.thinkingConfig = { thinkingLevel: 'minimal' };
  } else if (g.quickChat && /^gemini-2\.5-flash(?:-|$)/.test(model)) {
    gc.thinkingConfig = { thinkingBudget: 0 };
  } else if (g.thinkingBudget != null) {
    const tb = Number(g.thinkingBudget) || 0;
    gc.thinkingConfig = { thinkingBudget: (/pro/i.test(model) && tb < 128) ? 128 : tb };
  }
  return gc;
}

function toContents(messages) {
  return (messages || []).map(m => ({
    role: m.role === 'assistant' || m.role === 'model' ? 'model' : 'user',
    parts: Array.isArray(m.content) ? m.content : [{ text: String(m.content == null ? '' : m.content) }],
  }));
}

/* Tek bir üretim çağrısı. Başarıda { text, finishReason, usage } döner; her
   başarısızlık sınıflandırılmış bir AiCallError fırlatır. Boş aday / güvenlik
   engeli API açısından başarılı sayılır ve boş metin döner — onu reddetmek
   doğrulayıcının işi (şema hatası olarak sayılır). */
async function generate({ apiKey, model, system, messages, generation, signal, cachedContent, fetchImpl, now, onText }) {
  const f = fetchImpl || fetch;
  const body = {
    contents: toContents(messages),
    generationConfig: buildGenerationConfig(model, generation),
  };
  if (cachedContent) body.cachedContent = cachedContent;
  else body.systemInstruction = { parts: [{ text: String(system || '') }] };
  let r;
  try {
    const method = onText ? 'streamGenerateContent?alt=sse' : 'generateContent';
    r = await f(`${API}/models/${encodeURIComponent(model)}:${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    throw classifyThrown(e, !!(signal && signal.reason === 'JOB_DEADLINE'));
  }
  if (!r.ok) {
    const j = await readJson(r);
    const err = classifyHttp(r.status, j, r.headers, now ? now() : Date.now());
    // Önbellekle ilgili bir ret: çağıran önbelleği düşürsün diye işaretleniyor.
    if (cachedContent && /cachedContent|cached content/i.test((j && j.error && j.error.message) || '')) err.cacheRejected = true;
    throw err;
  }
  if (onText) return readStream(r.body, onText);
  const j = await readJson(r);
  if (!j) throw new AiCallError('transient', 'EMPTY_BODY', { code: 'EMPTY_BODY', status: r.status });
  const result = readCandidate(j);
  return { ...result, text: result.text.trim() };
}

function readCandidate(j) {
  const cand = (j.candidates || [])[0];
  if (!cand) {
    const br = j.promptFeedback && j.promptFeedback.blockReason;
    return { text: '', finishReason: br ? 'BLOCKED:' + br : 'NO_CANDIDATE', usage: j.usageMetadata || null };
  }
  const text = (((cand.content || {}).parts) || []).filter(p => !p.thought).map(p => p.text || '').join('');
  return { text, finishReason: cand.finishReason || null, usage: j.usageMetadata || null };
}

// Each Gemini SSE event is a JSON envelope. Network chunks may split a
// Unicode codepoint, a line or an entire event. Never forward thought parts.
async function readStream(body, onText) {
  const decoder = new TextDecoder();
  let pending = '', data = [], text = '', finishReason = null, usage = null;
  const incomplete = () => new AiCallError('transient', 'STREAM_INTERRUPTED', { code: 'STREAM_INTERRUPTED' });
  async function line(raw) {
    const value = raw.replace(/\r$/, '');
    if (value.startsWith('data:')) data.push(value.slice(5).trimStart());
    if (value || !data.length) return;
    const event = data.join('\n');
    data = [];
    if (event === '[DONE]') return;
    const obj = JSON.parse(event);
    if (obj.error) throw incomplete();
    const part = readCandidate(obj);
    if (part.usage) usage = part.usage;
    if (part.finishReason && part.finishReason !== 'NO_CANDIDATE') finishReason = part.finishReason;
    if (finishReason && !['STOP', 'MAX_TOKENS'].includes(finishReason)) {
      throw new AiCallError('permanent', 'BLOCKED', { code: 'BLOCKED' });
    }
    if (part.text) {
      text += part.text;
      await onText(part.text);
    }
  }
  try {
    for await (const bytes of body) {
      const lines = (pending + decoder.decode(bytes, { stream: true })).split('\n');
      pending = lines.pop();
      for (const raw of lines) await line(raw);
    }
    await line(pending + decoder.decode());
    await line('');
  } catch (err) {
    if (err instanceof AiCallError) throw err;
    throw incomplete();
  }
  if (!finishReason) throw incomplete();
  return { text: text.trim(), finishReason, usage };
}

/* Anahtarın çağırabildiği modeller (yalnızca generateContent destekleyenler),
   id → { id, displayName, description }. Hata fırlatmaz — okunamazsa null döner
   ve router gerçek çağrının hatasından karar verir. */
async function listModels({ apiKey, signal, fetchImpl }) {
  const f = fetchImpl || fetch;
  const out = new Map();
  let token = '';
  try {
    for (let page = 0; page < 10; page++) {
      const u = `${API}/models?pageSize=1000${token ? '&pageToken=' + encodeURIComponent(token) : ''}`;
      const r = await f(u, { headers: { 'x-goog-api-key': apiKey }, signal });
      if (!r.ok) return null;
      const j = await readJson(r);
      if (!j) return null;
      (j.models || []).forEach(m => {
        const methods = m.supportedGenerationMethods || [];
        if (methods.length && !methods.includes('generateContent')) return;
        const id = String(m.name || '').replace(/^models\//, '');
        if (id && !out.has(id)) out.set(id, { id, displayName: m.displayName || id, description: m.description || '' });
      });
      token = j.nextPageToken || '';
      if (!token) break;
    }
  } catch (e) {
    return null;
  }
  return out;
}

/* Sistem talimatı için açık bağlam önbelleği oluşturur. Hata fırlatmaz. */
async function createCachedContent({ apiKey, model, system, ttlSeconds, signal, fetchImpl }) {
  const f = fetchImpl || fetch;
  try {
    const r = await f(`${API}/cachedContents`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        model: 'models/' + model,
        systemInstruction: { parts: [{ text: String(system || '') }] },
        ttl: `${Math.max(60, Number(ttlSeconds) || 3600)}s`,
      }),
      signal,
    });
    if (!r.ok) return null;
    const j = await readJson(r);
    if (!j || !j.name) return null;
    return { name: j.name, expireTime: j.expireTime || null };
  } catch (e) {
    return null;
  }
}

async function deleteCachedContent({ apiKey, name, fetchImpl }) {
  const f = fetchImpl || fetch;
  try {
    await f(`${API}/${name}`, { method: 'DELETE', headers: { 'x-goog-api-key': apiKey } });
  } catch (e) { /* en iyi çaba */ }
}

module.exports = { generate, listModels, createCachedContent, deleteCachedContent, buildGenerationConfig, toContents, API };
