/* ═══════════════════════════════════════════════════════════════════════════
   DERLEME — JSX'i yayına çıkarmadan ÖNCE bir kez derler

   Kaynak: index.html src/ altındaki parçalardan üretiliyor (assemble.js); build.js
   önce onu çalıştırıyor. travel.html tek dosya.
   Kaynak dosyalar (index.html, travel.html) değişmiyor: JSX orada yazılmaya
   devam ediyor ve yerelde doğrudan açılınca eskisi gibi tarayıcıda derleniyor.
   Bu betik yayın için dist/ klasörü üretir:

     - <script type="text/babel"> bloğu, tarayıcının kullandığı derleyicinin
       aynısıyla (node_modules'daki @babel/standalone 7, react preset, klasik
       runtime) düz JavaScript'e çevrilir ve yerine konur;
     - artık gerekmeyen @babel/standalone <script> etiketi (~3 MB) çıkarılır;
     - geri kalan statik dosyalar olduğu gibi dist/'e kopyalanır.

   Kullanıcının tarayıcısı artık 37 bin satırı her açılışta derlemiyor.

   Çalıştırma:  node build.js        (çıktı: dist/)
   ═══════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const babel = require('@babel/standalone');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'dist');

// Derlenecek sayfalar (her birinde tek bir text/babel bloğu var).
const PAGES = ['index.html', 'travel.html'];

// dist/'e KOPYALANMAYANLAR: sunucu tarafı kod, araçlar, testler, belgeler.
const SKIP_DIRS = new Set(['.git', '.github', '.claude', 'node_modules', 'functions', 'tools', 'api', 'dist', 'src', 'docs', 'rules-test']);
const SKIP_FILES = new Set(['build.js', 'assemble.js', 'check-syntax.js', 'deps.js']);
const SKIP_TEST = /-test\.js$/;   // testler yayına çıkmaz (yeni eklenen de kendiliğinden)
const SKIP_EXT = new Set(['.md', '.zip']);

/* KÜÇÜLTME — terser (node_modules/terser, depoda duruyor; @babel/standalone gibi kurulum gerekmez).
   Yalnızca yerel değişken adları kısaltılıyor: ÜST DÜZEY adlar (fonksiyonlar, sabitler) olduğu gibi
   kalıyor, çünkü betik tek genel kapsam ve sayfanın başka yerleri (print pencereleri, testler)
   onlara adıyla ulaşıyor. "unsafe" sıkıştırmalar kapalı. Paket UMD; kaynak haritası istenmediği için
   @jridgewell/source-map gerekmiyor, boş bir nesneyle karşılanıyor. MINIFY=0 küçültmeyi kapatır.
   Küçültme başarısız olursa yayın DURMUYOR: uyarı basılıp küçültülmemiş kod kullanılıyor. */
function loadTerser() {
  const src = fs.readFileSync(path.join(ROOT, 'node_modules/terser/dist/bundle.min.js'), 'utf8');
  const mod = { exports: {} };
  new Function('exports', 'module', 'require', src)(mod.exports, mod, n => (n === '@jridgewell/source-map' ? {} : require(n)));
  return mod.exports;
}
async function minify(code, file) {
  if (process.env.MINIFY === '0') return code;
  try {
    const r = await loadTerser().minify(code, {
      ecma: 2020, toplevel: false, keep_classnames: true,
      compress: { passes: 1, unsafe: false, drop_console: false },
      mangle: { toplevel: false },
      format: { comments: false },
    });
    return r.code;
  } catch (e) {
    console.warn(`  UYARI ${file}: küçültme başarısız, küçültülmemiş kod kullanılıyor — ${e.message}`);
    return code;
  }
}

const BABEL_TAG = /[ \t]*<script\b[^>]*@babel\/standalone[^>]*><\/script>[ \t]*\r?\n?/;

async function compilePage(file) {
  const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const open = html.indexOf('<script type="text/babel"');
  if (open < 0) throw new Error(file + ': text/babel bloğu bulunamadı');
  const start = html.indexOf('>', open) + 1;
  const end = html.indexOf('</script>', start);
  if (end < 0) throw new Error(file + ': text/babel bloğu kapanmıyor');
  if (html.indexOf('<script type="text/babel"', end) >= 0) {
    throw new Error(file + ': birden fazla text/babel bloğu var, build.js tek blok bekliyor');
  }

  const compiled = babel.transform(html.slice(start, end), {
    presets: ['react'], filename: file + '.jsx', compact: true, comments: false,
  }).code;
  const code = await minify(compiled, file);
  // Satır içi <script> içinde bu diziler HTML ayrıştırıcısını yanıltır.
  if (/<\/script|<!--/i.test(code)) throw new Error(file + ': derlenmiş kodda </script veya <!-- geçiyor');

  let out = html.slice(0, open) + '<script>\n' + code + '\n' + html.slice(end);
  if (!BABEL_TAG.test(out)) throw new Error(file + ': @babel/standalone etiketi bulunamadı');
  out = out.replace(BABEL_TAG, '');
  if (/text\/babel|@babel\/standalone/.test(out.replace(/<!--[\s\S]*?-->/g, ''))) {
    throw new Error(file + ': çıktıda hâlâ Babel izi var');
  }
  return { out, before: html.length, compiled: compiled.length, minified: code.length };
}

function copyTree(dir, rel) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? rel + '/' + ent.name : ent.name;
    const src = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (!rel && SKIP_DIRS.has(ent.name)) continue;
      fs.mkdirSync(path.join(OUT, r), { recursive: true });
      copyTree(src, r);
    } else if (!rel && (SKIP_FILES.has(ent.name) || SKIP_TEST.test(ent.name) || PAGES.includes(ent.name))) {
      continue;
    } else if (!SKIP_EXT.has(path.extname(ent.name))) {
      fs.copyFileSync(src, path.join(OUT, r));
    }
  }
}

// index.html src/ parçalarından üretiliyor; yayın hep güncel kaynaktan çıksın.
require('./assemble.js').assemble();

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
copyTree(ROOT, '');

(async () => {
  for (const file of PAGES) {
    const page = await compilePage(file);
    const { before, compiled, minified } = page;
    let { out } = page;
    /* Sürüm damgası (src/00-head.html'deki sürüm denetimi): sayfanın içeriğinin özeti. */
    if (file === 'index.html') {
      const tag = '<meta name="coachos-build" content="dev">';
      if (!out.includes(tag)) throw new Error('index.html: coachos-build etiketi yok');
      const v = crypto.createHash('sha256').update(out).digest('hex').slice(0, 16);
      out = out.replace(tag, tag.replace('dev', v));
      fs.writeFileSync(path.join(OUT, 'version.json'), JSON.stringify({ v }));
    }
    fs.writeFileSync(path.join(OUT, file), out);
    const kb = n => (n / 1024).toFixed(0) + ' KB';
    console.log(`  ok   ${file}  ${kb(before)} -> ${kb(out.length)}  (betik: derlenmiş ${kb(compiled)}, küçültülmüş ${kb(minified)})`);
  }
  console.log('dist/ hazır');
})().catch(e => { console.error(e); process.exit(1); });
