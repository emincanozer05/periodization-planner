/* Claude Duet bağlantısı (functions/mcp): OAuth akışı, izinli hesap listesi, MCP (JSON-RPC)
   ve araçların koçun verisini doğru okuması. Sahte Firestore yol tabanlı: 'a/b/c/d' gibi
   tam yollarla belge tutar; koleksiyon sorgusu doğrudan çocukları döndürür. */
const assert = require('assert');
const crypto = require('crypto');
const { section, ta, t } = require('./harness');
const oauth = require('../mcp/oauth');
const server = require('../mcp/server');
const tools = require('../mcp/tools');
const data = require('../mcp/data');

const NOW = Date.parse('2026-12-11T09:00:00Z');

function fakeDb(seed) {
  const store = new Map(Object.entries(seed || {}));
  const snap = (path) => {
    const v = store.get(path);
    return { id: path.split('/').pop(), exists: v !== undefined, data: () => (v === undefined ? undefined : JSON.parse(JSON.stringify(v))) };
  };
  const docRef = path => ({
    path,
    get: async () => snap(path),
    set: async v => { store.set(path, JSON.parse(JSON.stringify(v))); },
    delete: async () => { store.delete(path); },
  });
  const colRef = cpath => ({
    doc: id => docRef(cpath + '/' + id),
    get: async () => ({
      docs: [...store.keys()].filter(k => k.startsWith(cpath + '/') && !k.slice(cpath.length + 1).includes('/')).map(snap),
    }),
  });
  return {
    store,
    doc: docRef,
    collection: colRef,
    runTransaction: async fn => fn({ get: r => r.get(), delete: r => store.delete(r.path) }),
  };
}

const COACH = 'coachUid123';
const OTHER = 'otherUid456';
const day = n => new Date(NOW + n * 86400000).toISOString().slice(0, 10);

/* Eski düzende (kullanici_verileri) bir koçun verisi: bir takım, iki sporcu. */
function sampleData() {
  const srpe = [];
  for (let i = 27; i >= 0; i--) srpe.push({ date: day(-i), totalLoad: i < 7 ? 900 : 400 });
  return {
    exercises: [{ id: 'ex1', name: 'Back Squat' }],
    teams: [{
      id: 'T1', name: 'U18 Erkek',
      athletes: [
        { id: 'a1', name: 'Ali Yılmaz', position: 'Guard', photo: 'data:image/png;base64,AAAA', srpeLog: srpe,
          wellness: [{ date: day(-1), sleep: 2, fatigue: 2, soreness: 1, readiness: 2, painMap: { knee_l: 6 } }] },
        { id: 'a2', name: 'Can Demir', position: 'Center', srpeLog: [{ date: day(-2), totalLoad: 300 }], wellness: [] },
      ],
    }],
  };
}

function seedLegacy(uid, obj) {
  const s = JSON.stringify(obj);
  const half = Math.floor(s.length / 2);
  return {
    ['kullanici_verileri/' + uid]: { userId: uid, ids: ['h1', 'h2'] },
    ['kullanici_verileri/' + uid + '_h1']: { c: s.slice(0, half) },
    ['kullanici_verileri/' + uid + '_h2']: { c: s.slice(half) },
  };
}

const ISSUER = 'https://coach.example';
function mkDeps(seed, extra) {
  oauth.resetConfigCache();
  data.clearCache();
  const logs = [];
  return Object.assign({
    db: fakeDb(seed),
    now: () => NOW,
    issuer: ISSUER,
    log: (level, ev, f) => logs.push([level, ev, f]),
    logs,
    verifyIdToken: async tok => {
      if (tok === 'good-coach') return { uid: COACH, firebase: { sign_in_provider: 'google.com' } };
      if (tok === 'good-other') return { uid: OTHER, firebase: { sign_in_provider: 'password' } };
      if (tok === 'anon') return { uid: 'anonX', firebase: { sign_in_provider: 'anonymous' } };
      throw new Error('bad token');
    },
  }, extra || {});
}

/* Sahte Express req/res. */
function req(method, path, { body, query, headers } = {}) {
  const h = Object.assign({}, headers || {});
  return { method, path, body, query: query || {}, headers: h, get: k => h[k.toLowerCase()] };
}
function res() {
  const r = { statusCode: 200, headers: {}, body: undefined, redirectTo: null };
  r.status = c => { r.statusCode = c; return r; };
  r.set = (k, v) => { r.headers[k.toLowerCase()] = v; return r; };
  r.send = b => { r.body = b; return r; };
  r.redirect = (c, u) => { r.statusCode = c; r.redirectTo = u; return r; };
  r.json = () => JSON.parse(r.body);
  return r;
}
async function call(deps, method, path, opts) { const r = res(); await server.handle(req(method, path, opts), r, deps); return r; }

const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';
const VERIFIER = 'v'.repeat(50);
const CHALLENGE = crypto.createHash('sha256').update(VERIFIER).digest('base64url');

/* Baştan sona: kayıt → izin → kod → anahtar. */
async function connect(deps, idToken) {
  const reg = (await call(deps, 'POST', '/oauth/register', { body: { redirect_uris: [REDIRECT], client_name: 'Claude' } })).json();
  const q = { client_id: reg.client_id, redirect_uri: REDIRECT, response_type: 'code', code_challenge: CHALLENGE, code_challenge_method: 'S256', state: 'st8' };
  const ap = await call(deps, 'POST', '/oauth/authorize', { body: Object.assign({ idToken: idToken || 'good-coach' }, q) });
  if (ap.statusCode !== 200) return { reg, ap };
  const code = new URL(ap.json().redirect).searchParams.get('code');
  const tok = await call(deps, 'POST', '/oauth/token', {
    body: `grant_type=authorization_code&code=${code}&client_id=${reg.client_id}&redirect_uri=${encodeURIComponent(REDIRECT)}&code_verifier=${VERIFIER}`,
  });
  return { reg, ap, code, tok };
}
const allowCoach = { 'config/mcp': { allowedUids: [COACH] } };
const rpcCall = (deps, access, body) => call(deps, 'POST', '/mcp', { body, headers: { authorization: 'Bearer ' + access } });

section('CLAUDE DUET (MCP) — keşif ve giriş');

ta('keşif belgeleri doğru adresleri veriyor', async () => {
  const deps = mkDeps({});
  const pr = (await call(deps, 'GET', '/.well-known/oauth-protected-resource')).json();
  assert.strictEqual(pr.resource, ISSUER + '/api/mcp');
  assert.deepStrictEqual(pr.authorization_servers, [ISSUER]);
  const as = (await call(deps, 'GET', '/.well-known/oauth-authorization-server')).json();
  assert.strictEqual(as.token_endpoint, ISSUER + '/api/mcp/oauth/token');
  assert.deepStrictEqual(as.code_challenge_methods_supported, ['S256']);
  /* Vercel /api/mcp önekini taşıyarak da gelebilir */
  assert.strictEqual(server.routeOf({ path: '/api/mcp' }), '/mcp');
  assert.strictEqual(server.routeOf({ path: '/api/mcp/oauth/token' }), '/oauth/token');
});

ta('anahtarsız MCP isteği 401 ve resource_metadata başlığı alır', async () => {
  const deps = mkDeps(allowCoach);
  const r = await call(deps, 'POST', '/mcp', { body: { jsonrpc: '2.0', id: 1, method: 'tools/list' } });
  assert.strictEqual(r.statusCode, 401);
  assert.ok(/resource_metadata="https:\/\/coach\.example\/\.well-known\/oauth-protected-resource"/.test(r.headers['www-authenticate']));
  const r2 = await rpcCall(deps, 'x'.repeat(43), { jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.strictEqual(r2.statusCode, 401);
});

ta('yabancı dönüş adresi kaydedilemez', async () => {
  const deps = mkDeps({});
  const r = await call(deps, 'POST', '/oauth/register', { body: { redirect_uris: ['https://evil.example/cb'] } });
  assert.strictEqual(r.statusCode, 400);
  assert.strictEqual(r.json().error, 'invalid_redirect_uri');
  assert.ok(oauth.redirectOk('http://localhost:3334/callback'));
  assert.ok(!oauth.redirectOk('https://claude.ai.evil.example/cb'));
});

ta('izin sayfası: bilinmeyen istemcide yönlendirme yok, PKCE yoksa hata ile geri döner', async () => {
  const deps = mkDeps({});
  const bad = await call(deps, 'GET', '/oauth/authorize', { query: { client_id: 'mcp_nope_nope_nope', redirect_uri: REDIRECT } });
  assert.strictEqual(bad.statusCode, 400);
  assert.ok(!bad.redirectTo);
  const reg = (await call(deps, 'POST', '/oauth/register', { body: { redirect_uris: [REDIRECT] } })).json();
  const np = await call(deps, 'GET', '/oauth/authorize', { query: { client_id: reg.client_id, redirect_uri: REDIRECT, response_type: 'code', state: 's' } });
  assert.strictEqual(np.statusCode, 302);
  assert.ok(np.redirectTo.startsWith(REDIRECT) && /error=invalid_request/.test(np.redirectTo) && /state=s/.test(np.redirectTo));
  const ok = await call(deps, 'GET', '/oauth/authorize', { query: { client_id: reg.client_id, redirect_uri: REDIRECT, response_type: 'code', code_challenge: CHALLENGE, code_challenge_method: 'S256' } });
  assert.strictEqual(ok.statusCode, 200);
  assert.ok(/text\/html/.test(ok.headers['content-type']) && /Atletron/.test(ok.body));
  assert.ok(ok.headers['content-security-policy']);
});

ta('liste boşken kimse bağlanamaz (varsayılan kapalı); hesap kimliği gösterilir', async () => {
  const deps = mkDeps({});
  const { ap } = await connect(deps);
  assert.strictEqual(ap.statusCode, 403);
  assert.strictEqual(ap.json().error, 'not_allowed');
  assert.strictEqual(ap.json().uid, COACH);
});

ta('listede olmayan ve anonim hesap bağlanamaz', async () => {
  const deps = mkDeps(allowCoach);
  assert.strictEqual((await connect(deps, 'good-other')).ap.statusCode, 403);
  assert.strictEqual((await connect(deps, 'anon')).ap.statusCode, 401);
  assert.strictEqual((await connect(deps, 'forged')).ap.statusCode, 401);
});

ta('izinli koç bağlanır; kod tek kullanımlık; PKCE şart', async () => {
  const deps = mkDeps(Object.assign({}, allowCoach, seedLegacy(COACH, sampleData())));
  const { reg, code, tok } = await connect(deps);
  assert.strictEqual(tok.statusCode, 200, tok.body);
  const tj = tok.json();
  assert.ok(tj.access_token && tj.refresh_token && tj.token_type === 'Bearer');
  /* Firestore'da anahtarın kendisi değil özeti durur */
  assert.ok(![...deps.db.store.keys()].some(k => k.includes(tj.access_token)));
  assert.ok(deps.db.store.has('mcp_tokens/' + oauth.sha(tj.access_token)));
  /* aynı kod ikinci kez */
  const again = await call(deps, 'POST', '/oauth/token', { body: { grant_type: 'authorization_code', code, client_id: reg.client_id, redirect_uri: REDIRECT, code_verifier: VERIFIER } });
  assert.strictEqual(again.statusCode, 400);
  assert.strictEqual(again.json().error, 'invalid_grant');
  /* yanlış doğrulayıcı */
  const second = await connect(deps);
  const c2 = second.code;
  const wrong = await call(deps, 'POST', '/oauth/token', { body: { grant_type: 'authorization_code', code: c2, client_id: second.reg.client_id, redirect_uri: REDIRECT, code_verifier: 'w'.repeat(50) } });
  assert.strictEqual(wrong.json().error, 'invalid_grant');
});

ta('yenileme anahtarı döner, eskisi yanar; kapatma anahtarı her şeyi durdurur', async () => {
  const deps = mkDeps(Object.assign({}, allowCoach, seedLegacy(COACH, sampleData())));
  const { reg, tok } = await connect(deps);
  const t1 = tok.json();
  const ref = await call(deps, 'POST', '/oauth/token', { body: { grant_type: 'refresh_token', refresh_token: t1.refresh_token, client_id: reg.client_id } });
  assert.strictEqual(ref.statusCode, 200);
  const t2 = ref.json();
  assert.notStrictEqual(t2.access_token, t1.access_token);
  const reuse = await call(deps, 'POST', '/oauth/token', { body: { grant_type: 'refresh_token', refresh_token: t1.refresh_token } });
  assert.strictEqual(reuse.statusCode, 400);
  assert.strictEqual((await rpcCall(deps, t2.access_token, { jsonrpc: '2.0', id: 1, method: 'ping' })).statusCode, 200);
  /* config/mcp.enabled = false */
  await deps.db.doc('config/mcp').set({ allowedUids: [COACH], enabled: false });
  oauth.resetConfigCache();
  assert.strictEqual((await rpcCall(deps, t2.access_token, { jsonrpc: '2.0', id: 1, method: 'ping' })).statusCode, 401);
  /* listeden çıkarılınca da */
  await deps.db.doc('config/mcp').set({ allowedUids: [] });
  oauth.resetConfigCache();
  assert.strictEqual((await rpcCall(deps, t2.access_token, { jsonrpc: '2.0', id: 1, method: 'ping' })).statusCode, 401);
});

ta('süresi geçen erişim anahtarı reddedilir; geri alınan anahtar çalışmaz', async () => {
  const deps = mkDeps(Object.assign({}, allowCoach, seedLegacy(COACH, sampleData())));
  const { tok } = await connect(deps);
  const a = tok.json().access_token;
  const later = Object.assign({}, deps, { now: () => NOW + 2 * 3600 * 1000 });
  oauth.resetConfigCache();
  assert.strictEqual((await rpcCall(later, a, { jsonrpc: '2.0', id: 1, method: 'ping' })).statusCode, 401);
  const r = await call(deps, 'POST', '/oauth/revoke', { body: { token: a } });
  assert.strictEqual(r.statusCode, 200);
  assert.strictEqual((await rpcCall(deps, a, { jsonrpc: '2.0', id: 1, method: 'ping' })).statusCode, 401);
});

section('CLAUDE DUET (MCP) — JSON-RPC ve araçlar');

async function connected(seed) {
  const deps = mkDeps(Object.assign({}, allowCoach, seed || seedLegacy(COACH, sampleData())));
  const { tok } = await connect(deps);
  const access = tok.json().access_token;
  const rpc = async (method, params, id) => {
    const r = await rpcCall(deps, access, { jsonrpc: '2.0', id: id === undefined ? 1 : id, method, params });
    return r.statusCode === 202 ? null : r.json();
  };
  const tool = async (name, args) => {
    const out = await rpc('tools/call', { name, arguments: args || {} });
    const res = out.result;
    return { res, text: res.content[0].text, json: res.isError ? null : JSON.parse(res.content[0].text) };
  };
  return { deps, access, rpc, tool };
}

ta('initialize sürümü uzlaştırır; bildirim 202; bilinmeyen yöntem hata', async () => {
  const { deps, access, rpc } = await connected();
  const init = await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'claude' } });
  assert.strictEqual(init.result.protocolVersion, '2025-03-26');
  assert.ok(init.result.capabilities.tools && init.result.instructions);
  const odd = await rpc('initialize', { protocolVersion: '1999-01-01' });
  assert.strictEqual(odd.result.protocolVersion, '2025-06-18');
  const n = await rpcCall(deps, access, { jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.strictEqual(n.statusCode, 202);
  assert.strictEqual((await rpc('resources/list')).error.code, -32601);
  const get = await call(deps, 'GET', '/mcp', { headers: { authorization: 'Bearer ' + access } });
  assert.strictEqual(get.statusCode, 405);
});

ta('araç listesi yalnızca okuma araçları', async () => {
  const { rpc } = await connected();
  const list = (await rpc('tools/list')).result.tools;
  const names = list.map(x => x.name);
  ['get_overview', 'list_athletes', 'get_athlete', 'get_monitoring', 'get_load_board', 'get_calendar', 'get_record'].forEach(n => assert.ok(names.includes(n), n));
  list.forEach(x => {
    assert.ok(x.inputSchema && x.inputSchema.type === 'object', x.name);
    assert.strictEqual(x.annotations && x.annotations.readOnlyHint, true, x.name);
  });
  assert.ok(!names.some(n => /^(set|update|delete|create|add|write)_/.test(n)));
});

ta('get_overview bugünü ve var olan alanları verir (yeni alan kendiliğinden görünür)', async () => {
  const d = sampleData();
  d.teams[0].athletes[0].yeniOzellik = { x: 1 };
  d.yeniModul = [{ id: 'm1' }];
  const { tool } = await connected(seedLegacy(COACH, d));
  const { json, text } = await tool('get_overview');
  assert.strictEqual(json.today, '2026-12-11');
  assert.ok(/yeniModul/.test(text) && /yeniOzellik/.test(text));
  assert.ok(/U18 Erkek/.test(text));
});

ta('get_athlete adla bulur, gömülü fotoğrafı göndermez', async () => {
  const { tool } = await connected();
  const { json, text } = await tool('get_athlete', { athlete: 'ali yilmaz' });
  assert.ok(json, text);
  assert.ok(/a1/.test(text));
  assert.ok(!/base64/.test(text));
  const miss = await tool('get_athlete', { athlete: 'Mehmet' });
  assert.strictEqual(miss.res.isError, true);
});

ta('get_load_board: ACWR ve risk uygulamanın hesabıyla aynı', async () => {
  const lib = require('../import/applib');
  const { tool } = await connected();
  const { json, text } = await tool('get_load_board', { team_id: 'T1' });
  assert.ok(json, text);
  const a = sampleData().teams[0].athletes[0];
  const ref = '2026-12-11';
  const want = lib.athACWR(a, ref);
  assert.ok(text.includes(String(Math.round(want * 100) / 100)), 'ACWR ' + want + ' yanıtta yok: ' + text.slice(0, 400));
  assert.ok(/Ali Yılmaz/.test(text) && /readiness/i.test(text));
});

ta('get_monitoring wellness satırına readiness ve ağrı hesabını ekler', async () => {
  const { tool } = await connected();
  const { text } = await tool('get_monitoring', { athlete: 'a1', kinds: ['wellness'] });
  assert.ok(/_hesap/.test(text), text.slice(0, 300));
  assert.ok(/knee/i.test(text), text.slice(0, 500));
});

ta('get_record yol ile iner; bilinmeyen araç ve geçersiz yol hata sonucudur', async () => {
  const { tool, rpc } = await connected();
  const r = await tool('get_record', { path: ['teams', 'T1', 'athletes', 'a2'] });
  assert.ok(r.json && /Can Demir/.test(r.text), r.text);
  const bad = await tool('get_record', { path: ['yok'] });
  assert.strictEqual(bad.res.isError, true);
  const unk = await rpc('tools/call', { name: 'delete_everything', arguments: {} });
  assert.ok(unk.error || (unk.result && unk.result.isError));
});

ta('her koç yalnızca kendi verisini görür', async () => {
  const other = sampleData();
  other.teams[0].name = 'Başkasının Takımı';
  const seed = Object.assign({}, seedLegacy(COACH, sampleData()), seedLegacy(OTHER, other), { 'config/mcp': { allowedUids: [COACH, OTHER] } });
  const deps = mkDeps(seed);
  const { tok } = await connect(deps, 'good-coach');
  const out = (await rpcCall(deps, tok.json().access_token, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_overview', arguments: {} } })).json();
  assert.ok(!/Başkasının/.test(out.result.content[0].text));
});

ta('verisi olmayan hesap anlaşılır bir hata sonucu alır', async () => {
  const deps = mkDeps(allowCoach);
  const { tok } = await connect(deps);
  const out = (await rpcCall(deps, tok.json().access_token, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_overview', arguments: {} } })).json();
  assert.strictEqual(out.result.isError, true);
});

ta('yeni düzen (workspaces/{uid}) okunur; çöpteki sporcu görünmez', async () => {
  const ws = 'workspaces/' + COACH;
  const seed = Object.assign({}, allowCoach, {
    [ws]: { migrated: true, schemaVersion: 2 },
    [ws + '/state/root']: { schemaVersion: 2, _hasTeams: true, _split: ['exercises'] },
    [ws + '/exercises/ex1']: { name: 'Back Squat', _o: 0 },
    [ws + '/teams/T1']: { name: 'U18 Erkek', _o: 0, _hasAthletes: true },
    [ws + '/teams/T1/athletes/a1']: { name: 'Ali Yılmaz', _o: 0, _at: 1, _by: 'x' },
    [ws + '/teams/T1/athletes/a9']: { name: 'Silinen Oyuncu', _o: 1, _delG: 5 },
  });
  const { tool } = await connected(seed);
  const { text, res } = await tool('list_athletes', {});
  assert.ok(!res.isError, text);
  assert.ok(/Ali Yılmaz/.test(text), text);
  assert.ok(!/Silinen Oyuncu/.test(text));
  assert.ok(!/"_by"/.test(text));
});

t('slim gömülü medyayı ve çok uzun yazıyı kısaltır', () => {
  const o = tools.slim({ a: 'data:image/jpeg;base64,/9j/4AAQ', b: 'x'.repeat(5000), c: [1, { d: 'ok' }] });
  assert.strictEqual(o.a, '[gömülü medya]');
  assert.ok(o.b.length < 4100);
  assert.deepStrictEqual(o.c, [1, { d: 'ok' }]);
});
