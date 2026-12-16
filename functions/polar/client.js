/* ═══════════════════════════════════════════════════════════════════════════
   POLAR — veri uç noktaları için HTTP istemcisi (sporcunun token'ıyla)

   Geçici hatalar (ağ, 5xx) için üstel bekleme ile yeniden deneme: 1 sn, 2 sn, 4 sn.
   401 hemen düşer (izin kaldırılmış): yeniden denemek işe yaramaz.
   429 (Polar'ın istek sınırı) FARKLI: sınır bütün client için 15 dakikalık / 24 saatlik
   pencere (500 + 20 × kullanıcı / 15 dk). Saniyeler sonra yeniden denemek hiçbir şey
   kazandırmıyor, üstelik reddedilen istek de 24 saatlik sayaca yazılıyor. Bu yüzden 429'da
   en çok BİR kez, yalnızca Polar kısa bir bekleme söylüyorsa (Retry-After ≤ 10 sn) ya da
   hiçbir şey söylemiyorsa 2 sn beklenir; yoksa RATE_LIMITED hemen fırlatılır ve hatada
   pencerenin ne zaman açılacağı (`resetMs`) taşınır. Senkron bunu bütün sporcular için
   ortak bir "Polar'a şu saate kadar gitme" kaydına çevirir (sync.js, polar_meta/rate).
   Her yanıtın RateLimit-* başlıkları `client.rate`'te tutulur (log için).
   `deadline` (ms, `clock()` ile aynı saat) verilirse istemci ondan sonrasına
   taşmaz: istek zaman aşımı kalan süreye kısalır, sığmayan bekleme/yeniden deneme
   yapılmaz ve TIME_BUDGET fırlatılır. Bir sporcunun senkronu böylece function'ın
   süre sınırına çarpmaz (çarparsa Google bağlantıyı CORS başlığı olmadan keser ve
   tarayıcı bunu "Ağ hatası" olarak görür).
   ═══════════════════════════════════════════════════════════════════════════ */
const { POLAR, HTTP_TIMEOUT_MS } = require('./config');
const { PolarError } = require('./api');

const MAX_ATTEMPTS = 4;
const MAX_WAIT_MS = 10 * 1000;
const defaultSleep = ms => new Promise(r => setTimeout(r, ms));

const header = (res, k) => (res && res.headers && typeof res.headers.get === 'function' ? res.headers.get(k) : null);
/* "12, 345" → [12, 345]. Polar'ın RateLimit-* başlıkları birden çok pencere için virgüllü
   sayı taşıyabiliyor; biçim tanınmazsa boş dizi. */
const nums = v => String(v == null ? '' : v).split(/[,;\s]+/).map(x => (x !== '' && Number.isFinite(+x) ? +x : null)).filter(x => x != null);
function retryAfterMs(res, attempt) {
  const ra = header(res, 'retry-after');
  const sec = ra != null && ra !== '' && Number.isFinite(+ra) ? +ra : null;
  const backoff = 1000 * Math.pow(2, attempt);
  return Math.min(MAX_WAIT_MS, sec != null ? Math.max(sec * 1000, backoff) : backoff);
}
/* 429'dan sonra pencerenin açılmasına kalan süre (ms): önce Retry-After, yoksa
   RateLimit-Reset (saniye; birden çok pencere varsa en uzunu). Bilinmiyorsa null. */
function rateResetMs(res) {
  const ra = header(res, 'retry-after');
  if (ra != null && ra !== '' && Number.isFinite(+ra)) return Math.max(0, +ra * 1000);
  const r = nums(header(res, 'ratelimit-reset'));
  return r.length ? Math.max(...r) * 1000 : null;
}

const MIN_REQUEST_MS = 2000;   // bundan az süre kaldıysa yeni istek açılmaz

function makeClient({ fetch: fetchFn, accessToken, sleep, log, deadline, clock }) {
  const wait = sleep || defaultSleep;
  const note = log || (() => {});
  const nowMs = clock || (() => Date.now());
  const left = () => (deadline ? deadline - nowMs() : Infinity);
  const outOfTime = () => new PolarError('TIME_BUDGET', 0, 'Senkron süresi doldu; kalan veri bir sonraki senkronda alınacak.');
  const rate = { usage: null, limit: null, reset: null };
  const noteRate = res => {
    for (const k of ['usage', 'limit', 'reset']) {
      const v = header(res, 'ratelimit-' + k);
      if (v != null && v !== '') rate[k] = String(v).slice(0, 60);
    }
  };
  async function request(method, pathOrUrl) {
    const url = /^https:\/\//.test(pathOrUrl) ? pathOrUrl : POLAR.API_BASE + pathOrUrl;
    // Yalnızca Polar'ın kendi adresine token gönder (transaction yanıtındaki URL'ler dahil).
    if (!url.startsWith(POLAR.API_BASE + '/')) throw new PolarError('BAD_RESPONSE', 0, 'Beklenmeyen kaynak adresi.');
    let last = null;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      if (left() < MIN_REQUEST_MS) throw outOfTime();
      let res;
      try {
        let signal; try { signal = AbortSignal.timeout(Math.min(HTTP_TIMEOUT_MS, left())); } catch (e) { signal = undefined; }
        res = await fetchFn(url, { method, signal, headers: { Authorization: 'Bearer ' + accessToken, Accept: 'application/json' } });
      } catch (e) {
        last = new PolarError('NETWORK', 0, 'Polar sunucusuna ulaşılamadı.');
        const ms = 1000 * Math.pow(2, attempt);
        if (attempt < MAX_ATTEMPTS - 1 && left() - ms >= MIN_REQUEST_MS) { note('warn', 'polar_retry', { reason: 'NETWORK', attempt }); await wait(ms); continue; }
        if (attempt < MAX_ATTEMPTS - 1) throw outOfTime();
        throw last;
      }
      const status = res.status;
      noteRate(res);
      if (status === 429) {
        last = new PolarError('RATE_LIMITED', status, 'Polar istek sınırına ulaşıldı.');
        last.resetMs = rateResetMs(res);
        const ms = last.resetMs == null ? 2000 : last.resetMs;
        if (attempt === 0 && ms <= MAX_WAIT_MS && left() - ms >= MIN_REQUEST_MS) { note('warn', 'polar_retry', { reason: 429, attempt }); await wait(ms); continue; }
        note('warn', 'polar_rate_limited', { resetMs: last.resetMs, usage: rate.usage, limit: rate.limit });
        throw last;
      }
      if (status >= 500) {
        last = new PolarError('UPSTREAM', status, `Polar geçici olarak yanıt vermiyor (${status}).`);
        const ms = retryAfterMs(res, attempt);
        if (attempt < MAX_ATTEMPTS - 1 && left() - ms >= MIN_REQUEST_MS) { note('warn', 'polar_retry', { reason: status, attempt }); await wait(ms); continue; }
        if (attempt < MAX_ATTEMPTS - 1) throw outOfTime();
        throw last;
      }
      let text = '';
      try { text = await res.text(); } catch (e) { text = ''; }
      let json = null;
      if (text) { try { json = JSON.parse(text); } catch (e) { json = null; } }
      if (status === 401) throw new PolarError('UNAUTHORIZED', status, 'Polar erişimi reddetti (izin kaldırılmış olabilir).');
      return { status, json };
    }
    throw last;
  }
  return {
    rate,
    get: p => request('GET', p),
    post: p => request('POST', p),
    put: p => request('PUT', p),
  };
}

module.exports = { makeClient, MAX_ATTEMPTS };
