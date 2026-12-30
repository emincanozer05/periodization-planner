/* Tema Seç — theme.js. Varsayılan paletin türetilmiş değerleri uygulamanın ve ayrı sayfaların CSS'iyle
   aynı olmalı (tema seçilmemişken CSS, seçilmişken theme.js çiziyor); her renk seçiminde yazılar okunmalı.
   Çalıştırma:  node theme-test.js */
const fs = require('fs'), path = require('path');
const T = (() => { const w = { localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  new Function('window', 'localStorage', 'document', 'self', 'globalThis', fs.readFileSync(path.join(__dirname, 'theme.js'), 'utf8')).call(w, w, w.localStorage, undefined, w, w);
  return w.ATL_THEME; })();
let pass = 0, fail = 0;
function check(name, ok, detail) { ok ? pass++ : fail++; if (!ok || !/^·/.test(name)) console.log(`  ${ok ? 'GEÇTİ' : 'KALDI'}  ${name}${!ok && detail ? '\n          ' + detail : ''}`); }
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const norm = v => String(v).trim().toLowerCase().replace(/\s+/g, '');
const decl = (css, k) => { const m = css.match(new RegExp('(?:^|[;{\\s])' + k + ':([^;}]+)')); return m && norm(m[1]); };

const D = T.derive(T.DEF);
const akis = read('src/19zzzz-akis.css').match(/:root:not\(\[data-theme="light"\]\)\{([\s\S]*?)\n\}/)[1];
const off = Object.keys(D.vars).filter(k => decl(akis, k) !== norm(D.vars[k]));
check('varsayılan palet = uygulamanın stil değişkenleri', !off.length, off.map(k => `${k}: css ${decl(akis, k)} · theme.js ${norm(D.vars[k])}`).join(' | '));
for (const f of ['alerts.html', 'checkin.html', 'lift.html', 'weightroom.html', 'wellness.html', 'rpe.html']) {
  const css = read(f), bad = T.CORE.filter(k => { const v = decl(css, k); return v && v !== norm(D.vars[k]); });
  check(f + ': varsayılan palet aynı ve theme.js bağlı', !bad.length && /<script src="theme\.js" data-core>/.test(css), bad.map(k => `${k}: ${decl(css, k)} ≠ ${D.vars[k]}`).join(' | '));
}
check('tema seçilmemişse null (varsayılan renkler de)', T.norm(null) === null && T.norm(Object.assign({}, T.DEF)) === null && T.norm('x') === null);
check('bozuk renk varsayılana döner', T.norm({ a: '#ff0000', g: 'url(x)', s: 5 }).g === T.DEF.g);
const same = '<b style="color:#d5af6f;background:#1e1e1e">x</b>';
check('varsayılan temada çıktı değişmez', T.doc(same) === same);
T.apply({ a: '#0055ff', g: '#101a33', s: '#cc0000' });
const o = T.doc(same);
check('seçilen tema çıktıya işler', !/#d5af6f|#1e1e1e/i.test(o), o);

/* Uç seçimler dahil her üçlüde: yazı/zemin karşıtlıkları. */
const C = ['#000000', '#ffffff', '#ffff00', '#00ff00', '#0000ff', '#ff0000', '#7a0019', '#003366', '#552583', '#fdb927', '#d5af6f', '#1e1e1e'];
let worst = { txt: 99, ink: 99, sel: 99, paper: 99 };
for (const a of C) for (const g of C) for (const s of C) {
  const d = T.derive({ a, g, s }), v = d.vars;
  worst.txt = Math.min(worst.txt, T.contrast(v['--text'], v['--srf']), T.contrast(v['--muted'], v['--srf']));
  worst.ink = Math.min(worst.ink, T.contrast(v['--sel-ink'], v['--sel']));
  worst.sel = Math.min(worst.sel, T.contrast(v['--sel'], v['--srf']));
  worst.paper = Math.min(worst.paper, T.contrast(d.out['#8f6c2f'], '#ffffff'));
}
check('kart üstündeki yazı okunur (≥ 4.5)', worst.txt >= 4.5, JSON.stringify(worst));
check('seçili düğmenin yazısı okunur (≥ 4.5)', worst.ink >= 4.5, JSON.stringify(worst));
check('ana renk kart üstünde seçilir (≥ 3)', worst.sel >= 3, JSON.stringify(worst));
check('kâğıtta ana renk yazı olarak okunur (≥ 4.5)', worst.paper >= 4.5, JSON.stringify(worst));
console.log(`\n${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
