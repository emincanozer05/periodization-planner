/* ═══════════════════════════════════════════════════════════════════════════
   SAYI DOSYASI DENEMESİ — otomatik basış ve kalkışlar, koçun kör işaretlerine karşı

   Dosya uygulamada iner: Sprint analizi → ⋯ → Model doğrulaması → Sayı dosyası. İçinde gerçek
   sporcunun iskeleti vardır, DEPOYA KONMAZ (.gitignore). Video gerekmez, yeniden işaretleme de.

     node tools/sprint-field.js dosya.json [dosya2.json …]
     node tools/sprint-field.js dosya.json --base main     main dalındaki hesapla yan yana

   İki yer ölçülür: ilk dört adım kartı (dokuz kare, sırasıyla) ve video analizi (aynı ayağın aynı
   olayı, en yakını). Dosyada iki kez işaretlenen video varsa iki işaretin farkı da yazılır.
   ═══════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
const output = require('./sprint-output');

const LIMIT = { frames: 2, match: 0.05 };   // the coach's limit, and how far away an event is another one (s)
const KINDS = ['Basış', 'Kalkış', 'Tümü'], PLACES = { card: 'İlk dört adım kartı', video: 'Video analizi' };

// A video of the file as the calculation wants it.
function open(text, T) {
  const file = JSON.parse(text);
  if (file.v !== 1 || !Array.isArray(file.videos)) throw Error('Sayı dosyası değil.');
  return file.videos.map(({ fps, w, h, times, people, marks }) => ({
    fps, w, h, marks,
    clip: { ...T.timeline(times.map((t) => Math.round(t * 1e6)), 1e6), rate: fps },
    raw: people.map((list, i) => ({
      t: i / fps,
      people: list.map((flat) => Array.from({ length: flat.length / 3 }, (_, k) => flat.slice(3 * k, 3 * k + 3))),
    })),
  }));
}

// The coach's nine moments as events.
const moments = ({ foot, frames }) => frames.map((i, n) => ({ i, slot: n, on: n % 2 === 0, foot: (foot + (n >> 1)) % 2 }));
function found(app, v) {
  const card = app.card(v), none = { events: [] };
  return {
    card: card.foot == null ? [] : card.marks.flatMap((i, n) => (i == null ? [] : [{ i, slot: n, on: n % 2 === 0, foot: (card.foot + (n >> 1)) % 2, warned: card.warned[n] }])),
    video: (() => { try { return app.video(v); } catch { return none; } })().events,
  };
}
// Nearest pairs first. An event of the card also has to be the same one of the nine.
function match(v, want, got) {
  const far = Math.round(LIMIT.match * v.fps), pairs = [];
  want.forEach((t, a) => got.forEach((e, b) =>
    t.on === e.on && t.foot === e.foot && (e.slot == null || e.slot === t.slot) && Math.abs(t.i - e.i) <= far && pairs.push([Math.abs(t.i - e.i), a, b])));
  const A = new Map(), B = new Set();
  for (const [, a, b] of pairs.sort((x, y) => x[0] - y[0])) if (!A.has(a) && !B.has(b)) { A.set(a, b); B.add(b); }
  const ms = (i, j) => ((v.clip.clock[j] - v.clip.clock[i]) * 1000) / v.fps;
  const rows = want.map((t, a) => {
    const e = got[A.get(a)];
    return { ...t, d: e ? e.i - t.i : null, ms: e ? ms(t.i, e.i) : null, warned: !!e?.warned };
  });
  // Steps outside the marked ones were not looked at by the coach, so they are not extra.
  const extra = got.filter((e, b) => !B.has(b) && e.i >= want[0].i - far && e.i <= want.at(-1).i + far);
  return { rows, extra };
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : null; };
// 95 % range of a rate: by event (Wilson) and by video (drawing whole videos again), the wider one of both.
// Events of one video resemble each other, so counting them as independent alone would look too sure.
function range(groups) {
  const hits = groups.reduce((s, [k]) => s + k, 0), n = groups.reduce((s, [, m]) => s + m, 0);
  if (!n) return null;
  const z = 1.96, p = hits / n, c = (p + (z * z) / (2 * n)) / (1 + (z * z) / n),
    half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
  let seed = 1;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const drawn = Array.from({ length: 4000 }, () => {
    let k = 0, m = 0;
    for (let i = 0; i < groups.length; i++) { const g = groups[Math.floor(next() * groups.length)]; k += g[0]; m += g[1]; }
    return m ? k / m : p;
  }).sort((a, b) => a - b);
  return { rate: 100 * p, low: 100 * Math.min(c - half, drawn[100]), high: 100 * Math.max(c + half, drawn[3899]) };
}
function report(list, keep = () => true) {
  const videos = list.map(({ rows, extra }) => ({ rows: rows.filter(keep), extra: extra.filter(keep) }));
  const rows = videos.flatMap((v) => v.rows), paired = rows.filter((r) => r.d != null), good = (r) => r.d != null && Math.abs(r.d) <= LIMIT.frames;
  return {
    n: rows.length, missing: rows.length - paired.length, extra: videos.reduce((s, v) => s + v.extra.length, 0),
    hit: range(videos.map((v) => [v.rows.filter(good).length, v.rows.length])),
    bias: mean(paired.map((r) => r.d)), middle: median(paired.map((r) => r.d)), mae: mean(paired.map((r) => Math.abs(r.d))),
    biasMs: mean(paired.map((r) => r.ms)), maeMs: mean(paired.map((r) => Math.abs(r.ms))),
    // Wrong or missing without any mark on the screen.
    silent: rows.filter((r) => !good(r) && !r.warned).length,
  };
}
const kinds = [(e) => e.on, (e) => !e.on, () => true];
function measure(app, videos) {
  const out = { card: [], video: [] };
  for (const v of videos) {
    const got = found(app, v);
    for (const k of Object.keys(out)) out[k].push(match(v, moments(v.marks[0]), got[k]));
  }
  return out;
}
// The second marking of the same video against the first one.
function repeated(videos) {
  const list = videos.filter((v) => v.marks.length > 1).map((v) => match(v, moments(v.marks[0]), moments(v.marks[1])));
  return list.length ? { videos: list.length, kinds: kinds.map((k) => report(list, k)) } : null;
}

const num = (x, n = 1) => (x == null ? '—' : x.toFixed(n).replace('.', ',').replace('-', '−')), signed = (x, n) => (x > 0 ? '+' : '') + num(x, n);
const rate = (h) => (h ? `%${num(h.rate)} (${num(h.low, 0)}–${num(h.high, 0)})` : '—');
function table(head, rows) {
  const all = [head, ...rows], wide = head.map((_, c) => Math.max(...all.map((r) => String(r[c]).length)));
  return all.map((r) => r.map((x, c) => (c ? String(x).padStart(wide[c]) : String(x).padEnd(wide[c]))).join('   ')).join('\n');
}
const HEAD = ['', 'Olay', '±2 kare (%95 aralık)', 'Ort. fark', 'Ortanca', 'Mutlak hata', 'Eksik', 'Fazla', 'Uyarısız yanlış/eksik'];
const line = (name, r) => [name, r.n, rate(r.hit), `${signed(r.bias)} kare, ${signed(r.biasMs)} ms`, signed(r.middle), `${num(r.mae)} kare, ${num(r.maeMs)} ms`, r.missing, r.extra, r.silent];

function main(args) {
  const at = args.indexOf('--base'), base = at >= 0 ? args[at + 1] : null, files = args.filter((_, i) => at < 0 || (i !== at && i !== at + 1));
  if (!files.length || (at >= 0 && !base)) { console.log('Kullanım: node tools/sprint-field.js dosya.json [dosya2.json …] [--base <dal veya commit>]'); process.exit(1); }
  const now = output(), apps = [['Bu sürüm', now]];
  if (base) {
    const assemble = require('../assemble'), root = path.join(__dirname, '..');
    apps.unshift([base, output((p) => assemble.compile(p, execFileSync('git', ['show', base + ':src/' + p], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 })))]);
  }
  const videos = files.flatMap((f) => open(fs.readFileSync(f, 'utf8'), now.T));
  const results = apps.map(([name, app]) => [name, app, measure(app, videos)]);
  console.log(`${videos.length} video, koçun kör işaretlerine karşı. Fark artıysa otomatik kare geç kalıyor.\n`);
  for (const place of Object.keys(PLACES)) {
    console.log('── ' + PLACES[place]);
    console.log(table(HEAD, results.flatMap(([name, app, r]) => kinds.map((k, n) => line((base ? `${name} (sürüm ${app.D.version}) · ` : '') + KINDS[n], report(r[place], k))))) + '\n');
  }
  const twice = repeated(videos);
  console.log('── Koçun iki işareti arasındaki fark' + (twice ? ` · ${twice.videos} video` : ''));
  console.log(twice ? table(['', 'Olay', '±2 kare', 'Ort. fark', 'Mutlak fark', 'Eşleşmeyen'], twice.kinds.map((r, n) => [KINDS[n], r.n, '%' + num(r.hit.rate), `${signed(r.bias)} kare, ${signed(r.biasMs)} ms`, `${num(r.mae)} kare, ${num(r.maeMs)} ms`, r.missing])) : 'Dosyada iki kez işaretlenen video yok.');
  console.log('\n── Bilgi için, kabul kararında kullanılmaz · ' + PLACES.card);
  const last = results.at(-1)[2].card;
  const parts = [['Sol', (e) => e.foot === 0], ['Sağ', (e) => e.foot === 1], ...[1, 2, 3, 4, 5].map((n) => [n + '. adım', (e) => e.slot >> 1 === n - 1])];
  console.log(table(HEAD, parts.map(([name, keep]) => line(name, report(last, keep)))));
}
module.exports = { open, measure, report, repeated, kinds, range };
if (require.main === module) main(process.argv.slice(2));
