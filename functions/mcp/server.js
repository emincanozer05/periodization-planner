/* ═══════════════════════════════════════════════════════════════════════════
   CLAUDE DUET BAĞLANTISI — HTTPS uç noktaları (tek function: mcpApi)

   Vercel aynı alan adından buraya yönlendirir (vercel.json → rewrites), böylece
   Claude'a verilen adres sitenin kendi adresi olur:
     POST /api/mcp                                   MCP (Streamable HTTP, JSON yanıt, oturumsuz)
     GET  /.well-known/oauth-protected-resource      RFC 9728
     GET  /.well-known/oauth-authorization-server    RFC 8414
     POST /api/mcp/oauth/register                    RFC 7591 dinamik istemci kaydı
     GET  /api/mcp/oauth/authorize                   izin sayfası (page.js)
     POST /api/mcp/oauth/authorize                   koçun kararı (Firebase ID token ile)
     POST /api/mcp/oauth/token                       kod / yenileme → erişim anahtarı
     POST /api/mcp/oauth/revoke                      RFC 7009

   MCP tarafı bilerek küçük: SDK yok, oturum yok, akış (SSE) yok. Her istek kendi
   başına doğrulanır ve JSON ile yanıtlanır; spesifikasyonun izin verdiği en sade biçim.
   ═══════════════════════════════════════════════════════════════════════════ */
const oauth = require('./oauth');
const tools = require('./tools');
const data = require('./data');
const page = require('./page');

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER_INFO = { name: 'coachos', title: 'Atletron', version: '1.0.0' };

const INSTRUCTIONS = [
  'Atletron is a basketball strength & conditioning platform. You are reading one coach\'s own data, read-only.',
  'Start with get_overview (it also gives today\'s date in Europe/Istanbul and every field that exists now).',
  'Readiness and wellness scales are 1-5 (higher = better). Loads are sRPE × minutes (AU).',
  'Youth players are on the roster: treat pain, injury and health data with care and never share it outside this conversation.',
  'You cannot change anything in Atletron. Suggest changes to the coach; they decide.',
].join(' ');

function routeOf(req) {
  let p = String(req.path || '/');
  if (p.startsWith('/api/mcp')) p = p.slice('/api/mcp'.length) || '/mcp';
  return p.replace(/\/+$/, '') || '/';
}

function sendJson(res, status, obj, cors) {
  res.status(status);
  res.set('Content-Type', 'application/json; charset=utf-8');
  res.set('Cache-Control', 'no-store');
  if (cors) res.set('Access-Control-Allow-Origin', '*');
  res.send(JSON.stringify(obj));
}

function sendHtml(res, status, html) {
  res.status(status);
  res.set('Content-Type', 'text/html; charset=utf-8');
  res.set('Cache-Control', 'no-store');
  res.set('Content-Security-Policy', page.CSP);
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'no-referrer');
  res.send(html);
}

const oauthError = (res, e) => sendJson(res, e.status || 400,
  Object.assign({ error: e.code || 'invalid_request', error_description: e.message }, e.uid ? { uid: e.uid } : {}), true);

/* Gövde: JSON ya da form (token uç noktası form-urlencoded kullanır). Cloud Functions ikisini de çözer. */
function bodyOf(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  const raw = req.rawBody ? req.rawBody.toString('utf8') : typeof req.body === 'string' ? req.body : '';
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (e) { /* form */ }
  const o = {};
  new URLSearchParams(raw).forEach((v, k) => { o[k] = v; });
  return o;
}

/* ── MCP (JSON-RPC 2.0) ───────────────────────────────────────────────────── */
const rpcErr = (id, code, message) => ({ jsonrpc: '2.0', id: id === undefined ? null : id, error: { code, message } });

async function rpc(msg, ctxOf) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return rpcErr(msg && msg.id, -32600, 'Invalid Request');
  const note = msg.id === undefined || msg.id === null;
  const ok = result => (note ? null : { jsonrpc: '2.0', id: msg.id, result });
  const p = msg.params && typeof msg.params === 'object' ? msg.params : {};
  switch (msg.method) {
    case 'initialize': {
      const v = VERSIONS.includes(p.protocolVersion) ? p.protocolVersion : VERSIONS[0];
      return ok({ protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: SERVER_INFO, instructions: INSTRUCTIONS });
    }
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: tools.listTools() });
    case 'tools/call': {
      if (typeof p.name !== 'string') return rpcErr(msg.id, -32602, 'Missing tool name');
      let ctx;
      try { ctx = await ctxOf(); }
      catch (e) {
        if (e instanceof data.DataError) return ok({ isError: true, content: [{ type: 'text', text: e.message }] });
        throw e;
      }
      return ok(await tools.callTool(p.name, p.arguments, ctx));
    }
    default:
      if (note) return null;   // bildirimler (notifications/initialized…) yanıtsız
      return rpcErr(msg.id, -32601, 'Method not found');
  }
}

async function handleMcp(req, res, deps) {
  const resourceMeta = deps.issuer + '/.well-known/oauth-protected-resource';
  if (req.method === 'GET' || req.method === 'DELETE') { res.set('Allow', 'POST'); return sendJson(res, 405, rpcErr(null, -32000, 'Use POST')); }
  if (req.method !== 'POST') { res.set('Allow', 'POST'); return sendJson(res, 405, rpcErr(null, -32000, 'Method not allowed')); }
  const h = String(req.get ? req.get('authorization') || '' : (req.headers && req.headers.authorization) || '');
  const m = /^Bearer\s+(.+)$/i.exec(h);
  const uid = m ? await oauth.verifyAccess(deps, m[1].trim()) : null;
  if (!uid) {
    res.set('WWW-Authenticate', `Bearer resource_metadata="${resourceMeta}"` + (m ? ', error="invalid_token"' : ''));
    return sendJson(res, 401, rpcErr(null, -32001, 'Unauthorized'));
  }
  const body = bodyOf(req);
  let ctx = null;
  const ctxOf = async () => {
    if (ctx) return ctx;
    const d = await data.loadCoachData(deps, uid);
    ctx = {
      data: d.data, source: d.source, readAt: d.readAt, today: tools.istDate(deps.now()),
      polar: deps.loadPolar ? opts => deps.loadPolar(Object.assign({ coachUid: uid }, opts)) : null,
    };
    return ctx;
  };
  const batch = Array.isArray(body);
  const msgs = batch ? body : [body];
  if (!msgs.length) return sendJson(res, 400, rpcErr(null, -32600, 'Empty batch'));
  const out = [];
  for (const msg of msgs) {
    try { const r = await rpc(msg, ctxOf); if (r) out.push(r); }
    catch (e) {
      deps.log('error', 'rpc_failed', { method: msg && msg.method, error: String((e && e.message) || e).slice(0, 300) });
      if (msg && msg.id != null) out.push(rpcErr(msg.id, -32603, 'Internal error'));
    }
  }
  if (!out.length) { res.status(202); return res.send(''); }
  deps.log('info', 'rpc', { uid: uid.slice(0, 6), methods: msgs.map(x => x && x.method).join(',').slice(0, 200) });
  return sendJson(res, 200, batch ? out : out[0]);
}

/* deps: { db, verifyIdToken, issuer, now, log, loadPolar? } */
async function handle(req, res, deps) {
  const route = routeOf(req);
  res.set('X-Content-Type-Options', 'nosniff');
  try {
    if (route.startsWith('/.well-known/') && req.method === 'OPTIONS' || (route.startsWith('/oauth/') && req.method === 'OPTIONS')) {
      res.set('Access-Control-Allow-Origin', '*');
      res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, MCP-Protocol-Version');
      res.status(204); return res.send('');
    }
    const meta = oauth.metadata(deps.issuer, deps.issuer + '/api/mcp');
    if (route === '/.well-known/oauth-protected-resource' || route.startsWith('/.well-known/oauth-protected-resource/')) return sendJson(res, 200, meta.protectedResource, true);
    if (route === '/.well-known/oauth-authorization-server' || route.startsWith('/.well-known/oauth-authorization-server/')
      || route === '/.well-known/openid-configuration') return sendJson(res, 200, meta.authorizationServer, true);
    if (route === '/mcp' || route === '/') return await handleMcp(req, res, deps);

    if (route === '/oauth/register') {
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'invalid_request' }, true);
      return sendJson(res, 201, await oauth.registerClient(deps, bodyOf(req)), true);
    }
    if (route === '/oauth/authorize') {
      if (req.method === 'GET') {
        const q = req.query || {};
        let client;
        try { client = await oauth.checkAuthorizeParams(deps, q); }
        catch (e) {
          if (e.redirect) { res.redirect(302, oauthRedirect(q.redirect_uri, { error: e.code, error_description: e.message, state: q.state })); return null; }
          return sendHtml(res, 400, page.errorPage(e.message));
        }
        const keep = ['client_id', 'redirect_uri', 'response_type', 'code_challenge', 'code_challenge_method', 'state', 'scope', 'resource'];
        const params = {};
        keep.forEach(k => { if (typeof q[k] === 'string') params[k] = q[k]; });
        return sendHtml(res, 200, page.consentPage(params, client.name));
      }
      if (req.method === 'POST') return sendJson(res, 200, await oauth.approve(deps, bodyOf(req)));
      return sendJson(res, 405, { error: 'invalid_request' });
    }
    if (route === '/oauth/token') {
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'invalid_request' }, true);
      return sendJson(res, 200, await oauth.token(deps, bodyOf(req)), true);
    }
    if (route === '/oauth/revoke') {
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'invalid_request' }, true);
      return sendJson(res, 200, await oauth.revoke(deps, bodyOf(req)), true);
    }
    return sendJson(res, 404, { error: 'not_found' });
  } catch (e) {
    if (e instanceof oauth.OAuthError) return oauthError(res, e);
    deps.log('error', 'request_failed', { route, error: String((e && e.message) || e).slice(0, 300) });
    return sendJson(res, 500, { error: 'server_error' });
  }
}

function oauthRedirect(uri, params) {
  const u = new URL(uri);
  for (const k in params) if (params[k]) u.searchParams.set(k, params[k]);
  return u.toString();
}

module.exports = { handle, routeOf, rpc, INSTRUCTIONS };
