/* ═══════════════════════════════════════════════════════════════════════════
   CLAUDE DUET BAĞLANTISI — OAuth 2.1 (yetkilendirme sunucusu)

   Claude'un "custom connector" akışı: Claude kendini kaydeder (dinamik istemci kaydı,
   RFC 7591), koçu /authorize sayfasına gönderir; koç Atletron hesabıyla (Firebase)
   girer ve izin verir; Claude dönen kodu PKCE ile erişim anahtarına çevirir.

   Kim bağlanabilir: YALNIZCA config/mcp belgesindeki allowedUids listesindeki
   hesaplar. Liste boşsa ya da belge yoksa kimse bağlanamaz (varsayılan kapalı).
   Sporcuların sağlık ve ağrı verisi var; uç hiçbir koşulda açık kalmamalı.
   Bağlanan hesap yalnızca KENDİ verisini görür (workspaces/{uid}, kullanici_verileri/{uid}).

   Sır yok: anahtarlar rastgele üretilir, Firestore'da yalnızca SHA-256 özetleri durur
   (mcp_tokens, mcp_codes). Sızan bir veritabanı yedeği anahtarı vermez.
   Kapatma anahtarı: config/mcp.enabled = false → bütün anahtarlar o an geçersiz.
   revokedBefore (zaman) → o andan önce verilmiş bütün anahtarlar geçersiz.
   ═══════════════════════════════════════════════════════════════════════════ */
const crypto = require('crypto');

const COL = { CLIENTS: 'mcp_clients', CODES: 'mcp_codes', TOKENS: 'mcp_tokens' };
const CONFIG_DOC = 'config/mcp';
const SCOPE = 'coachos.read';
const CODE_TTL = 5 * 60 * 1000;
const ACCESS_TTL = 60 * 60 * 1000;
const REFRESH_TTL = 30 * 24 * 60 * 60 * 1000;
const CFG_MS = 30 * 1000;

/* Claude'un dönüş adresleri (web ve masaüstü claude.ai / claude.com üzerinden döner; Claude Code yerel port kullanır). */
const REDIRECT_HOSTS = ['claude.ai', 'claude.com'];

class OAuthError extends Error {
  constructor(status, code, message) { super(message || code); this.status = status; this.code = code; }
}

const rand = (n = 32) => crypto.randomBytes(n).toString('base64url');
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const s256 = v => crypto.createHash('sha256').update(String(v)).digest('base64url');
/* Firestore Timestamp, Date, sayı ya da ISO metni → ms. Okunamayan zaman null; süre denetimleri null'u "geçmiş" sayar. */
const ms = v => {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (v instanceof Date) return v.getTime();
  if (typeof v === 'string') { const n = Date.parse(v); return isNaN(n) ? null : n; }
  return null;
};

function redirectOk(u) {
  let x;
  try { x = new URL(u); } catch (e) { return false; }
  if (x.hash || x.username || x.password) return false;
  if (x.protocol === 'https:' && REDIRECT_HOSTS.includes(x.hostname)) return true;
  return x.protocol === 'http:' && (x.hostname === 'localhost' || x.hostname === '127.0.0.1');
}

/* ── ayar (config/mcp) ────────────────────────────────────────────────────── */
let cfgCache = { at: 0, v: null };
async function readConfig(deps) {
  const now = deps.now();
  if (cfgCache.v && now - cfgCache.at < CFG_MS) return cfgCache.v;
  const s = await deps.db.doc(CONFIG_DOC).get();
  const d = s.exists ? (s.data() || {}) : {};
  const v = {
    enabled: d.enabled !== false,
    allowedUids: Array.isArray(d.allowedUids) ? d.allowedUids.filter(x => typeof x === 'string' && x) : [],
    revokedBefore: ms(d.revokedBefore),
  };
  cfgCache = { at: now, v };
  return v;
}
const resetConfigCache = () => { cfgCache = { at: 0, v: null }; };
const allowed = (cfg, uid) => cfg.enabled && cfg.allowedUids.includes(uid);

/* ── istemci kaydı ────────────────────────────────────────────────────────── */
async function registerClient(deps, body) {
  const b = body && typeof body === 'object' ? body : {};
  const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.map(String) : [];
  if (!uris.length || uris.length > 5) throw new OAuthError(400, 'invalid_redirect_uri', 'redirect_uris 1-5 adres olmalı.');
  const bad = uris.find(u => !redirectOk(u));
  if (bad) throw new OAuthError(400, 'invalid_redirect_uri', 'İzin verilmeyen dönüş adresi: ' + bad);
  const name = String(b.client_name || 'MCP istemcisi').slice(0, 100);
  const clientId = 'mcp_' + rand(18);
  const now = deps.now();
  await deps.db.collection(COL.CLIENTS).doc(clientId).set({ redirectUris: uris, name, createdAt: new Date(now) });
  return {
    client_id: clientId, client_id_issued_at: Math.floor(now / 1000), client_name: name,
    redirect_uris: uris, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'],
    token_endpoint_auth_method: 'none',
  };
}

async function getClient(deps, clientId) {
  if (typeof clientId !== 'string' || !/^mcp_[A-Za-z0-9_-]{10,60}$/.test(clientId)) return null;
  const s = await deps.db.collection(COL.CLIENTS).doc(clientId).get();
  return s.exists ? Object.assign({ id: clientId }, s.data()) : null;
}

/* /authorize isteğinin parametreleri. İstemci ya da dönüş adresi tutmuyorsa yönlendirme YAPILMAZ (açık yönlendirici olmasın). */
async function checkAuthorizeParams(deps, q) {
  const client = await getClient(deps, q.client_id);
  if (!client) throw new OAuthError(400, 'invalid_client', 'Bilinmeyen istemci. Claude\'da bağlantıyı kaldırıp yeniden ekle.');
  if (!(client.redirectUris || []).includes(q.redirect_uri)) throw new OAuthError(400, 'invalid_request', 'Dönüş adresi bu istemciye kayıtlı değil.');
  const redirectable = code => new OAuthError(302, code);
  if (q.response_type !== 'code') throw Object.assign(redirectable('unsupported_response_type'), { redirect: true });
  if (!q.code_challenge || q.code_challenge_method !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(q.code_challenge)) {
    throw Object.assign(redirectable('invalid_request'), { redirect: true, message: 'PKCE (S256) zorunlu.' });
  }
  return client;
}

function redirectWith(uri, params) {
  const u = new URL(uri);
  for (const k in params) if (params[k] != null && params[k] !== '') u.searchParams.set(k, params[k]);
  return u.toString();
}

/* Koç izin verdi: kimliği doğrula, listedeyse kod üret, dönüş adresini döndür. */
async function approve(deps, body) {
  const q = body && typeof body === 'object' ? body : {};
  const client = await checkAuthorizeParams(deps, q);
  if (q.decision === 'deny') return { redirect: redirectWith(q.redirect_uri, { error: 'access_denied', state: q.state, iss: deps.issuer }) };
  let tok;
  try { tok = await deps.verifyIdToken(String(q.idToken || '')); }
  catch (e) { throw new OAuthError(401, 'login_required', 'Oturum doğrulanamadı. Yeniden giriş yap.'); }
  const provider = tok && tok.firebase && tok.firebase.sign_in_provider;
  if (!tok || !tok.uid || provider === 'anonymous') throw new OAuthError(401, 'login_required', 'Atletron hesabınla giriş yapmalısın.');
  const cfg = await readConfig(deps);
  if (!allowed(cfg, tok.uid)) {
    const e = new OAuthError(403, 'not_allowed', cfg.enabled ? 'Bu hesap Claude bağlantısı için izinli değil.' : 'Claude bağlantısı kapalı.');
    e.uid = tok.uid;
    throw e;
  }
  const code = rand(32);
  await deps.db.collection(COL.CODES).doc(sha(code)).set({
    uid: tok.uid, clientId: client.id, redirectUri: q.redirect_uri, challenge: q.code_challenge,
    scope: SCOPE, resource: typeof q.resource === 'string' ? q.resource.slice(0, 300) : null,
    expiresAt: new Date(deps.now() + CODE_TTL),
  });
  return { redirect: redirectWith(q.redirect_uri, { code, state: q.state, iss: deps.issuer }) };
}

async function issuePair(deps, uid, clientId) {
  const now = deps.now();
  const access = rand(32), refresh = rand(32);
  const base = { uid, clientId, scope: SCOPE, createdAt: new Date(now) };
  await Promise.all([
    deps.db.collection(COL.TOKENS).doc(sha(access)).set(Object.assign({ kind: 'access', expiresAt: new Date(now + ACCESS_TTL) }, base)),
    deps.db.collection(COL.TOKENS).doc(sha(refresh)).set(Object.assign({ kind: 'refresh', expiresAt: new Date(now + REFRESH_TTL) }, base)),
  ]);
  return { access_token: access, token_type: 'Bearer', expires_in: ACCESS_TTL / 1000, refresh_token: refresh, scope: SCOPE };
}

/* /token: authorization_code (PKCE) ya da refresh_token (döndürülür: eski yenileme anahtarı silinir). */
async function token(deps, body) {
  const b = body && typeof body === 'object' ? body : {};
  const now = deps.now();
  const cfg = await readConfig(deps);
  if (b.grant_type === 'authorization_code') {
    const ref = deps.db.collection(COL.CODES).doc(sha(b.code || ''));
    const rec = await deps.db.runTransaction(async tx => {
      const s = await tx.get(ref);
      if (!s.exists) return null;
      tx.delete(ref);                       // kod tek kullanımlık: doğru da yanlış da olsa yanar
      return s.data() || {};
    });
    if (!rec) throw new OAuthError(400, 'invalid_grant', 'Kod geçersiz ya da kullanılmış.');
    if (!(ms(rec.expiresAt) >= now)) throw new OAuthError(400, 'invalid_grant', 'Kodun süresi doldu.');
    if (rec.clientId !== b.client_id || rec.redirectUri !== b.redirect_uri) throw new OAuthError(400, 'invalid_grant', 'Kod bu istemciye ait değil.');
    if (!b.code_verifier || s256(b.code_verifier) !== rec.challenge) throw new OAuthError(400, 'invalid_grant', 'PKCE doğrulanamadı.');
    if (!allowed(cfg, rec.uid)) throw new OAuthError(400, 'invalid_grant', 'Hesap artık izinli değil.');
    return issuePair(deps, rec.uid, rec.clientId);
  }
  if (b.grant_type === 'refresh_token') {
    const ref = deps.db.collection(COL.TOKENS).doc(sha(b.refresh_token || ''));
    const rec = await deps.db.runTransaction(async tx => {
      const s = await tx.get(ref);
      if (!s.exists) return null;
      tx.delete(ref);
      return s.data() || {};
    });
    if (!rec || rec.kind !== 'refresh') throw new OAuthError(400, 'invalid_grant', 'Yenileme anahtarı geçersiz.');
    if (!(ms(rec.expiresAt) >= now)) throw new OAuthError(400, 'invalid_grant', 'Yenileme anahtarının süresi doldu.');
    if (b.client_id && b.client_id !== rec.clientId) throw new OAuthError(400, 'invalid_grant', 'Anahtar bu istemciye ait değil.');
    if (cfg.revokedBefore && ms(rec.createdAt) < cfg.revokedBefore) throw new OAuthError(400, 'invalid_grant', 'Anahtar geri alındı.');
    if (!allowed(cfg, rec.uid)) throw new OAuthError(400, 'invalid_grant', 'Hesap artık izinli değil.');
    return issuePair(deps, rec.uid, rec.clientId);
  }
  throw new OAuthError(400, 'unsupported_grant_type');
}

async function revoke(deps, body) {
  const t = body && typeof body === 'object' ? String(body.token || '') : '';
  if (t) await deps.db.collection(COL.TOKENS).doc(sha(t)).delete().catch(() => {});
  return {};
}

/* MCP isteğinin Bearer anahtarı → uid. Geçersizse null. */
async function verifyAccess(deps, bearer) {
  if (!bearer || bearer.length < 20 || bearer.length > 200) return null;
  const s = await deps.db.collection(COL.TOKENS).doc(sha(bearer)).get();
  if (!s.exists) return null;
  const d = s.data() || {};
  if (d.kind !== 'access' || !(ms(d.expiresAt) > deps.now())) return null;
  const cfg = await readConfig(deps);
  if (cfg.revokedBefore && ms(d.createdAt) < cfg.revokedBefore) return null;
  if (!allowed(cfg, d.uid)) return null;
  return d.uid;
}

function metadata(issuer, resource) {
  return {
    protectedResource: {
      resource, authorization_servers: [issuer], scopes_supported: [SCOPE],
      bearer_methods_supported: ['header'], resource_name: 'Atletron',
    },
    authorizationServer: {
      issuer,
      authorization_endpoint: issuer + '/api/mcp/oauth/authorize',
      token_endpoint: issuer + '/api/mcp/oauth/token',
      registration_endpoint: issuer + '/api/mcp/oauth/register',
      revocation_endpoint: issuer + '/api/mcp/oauth/revoke',
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: [SCOPE],
    },
  };
}

module.exports = {
  COL, CONFIG_DOC, SCOPE, REDIRECT_HOSTS, OAuthError,
  readConfig, resetConfigCache, registerClient, getClient, checkAuthorizeParams, approve, token, revoke, verifyAccess,
  metadata, redirectOk, sha, s256,
};
