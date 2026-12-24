/* ═══════════════════════════════════════════════════════════════════════════
   UYGULAMA KÜTÜPHANESİ → SUNUCU — functions/import/applib.js'i src/app'ten üretir

   Sunucu tarafı içe aktarım (senkron analizi S5, functions/import/logs.js) gönderimi
   sporcunun kaydına uygulamanın KENDİ koduyla işler: aynı birleştirme (mergeCheckins,
   liftMerge — koçun sildiği geri gelmez, en son gönderim kazanır, koçun elle düzelttiği
   alan korunur) ve aynı belge kodlaması (smEnc / smDec, ay kovası sırası). Elle kopya
   zamanla ayrışırdı; bu betik istenen adları ve bağımlılıklarını Babel'in çözümlemesiyle
   src/app'ten olduğu gibi keser. functions/ yalnızca kendi klasörüyle deploy edildiği
   için sonuç orada durur ve depoya girer.

   Çalıştırma:
     node tools/applib.js           yeniden üret
     node tools/applib.js --check   üretilmişle aynı mı (CI: syntax.yml)
   ═══════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { parser, traverse } = require('@babel/standalone').packages;
const trav = traverse.default || traverse;

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'functions', 'import', 'applib.js');
const WANT = ['mergeCheckins', 'liftMerge', 'checkinSrcId', 'NORM',
  'smEnc', 'smDec', 'smLogEntryOk', 'smByOrder', 'smMonth', 'smOrder', 'smLogKeys', 'smCanon', 'smIsObj', 'SM_GAP',
  /* Claude Duet bağlantısı (functions/mcp): belgelerden veriyi kurmak ve Yük Panosu'nun hesabı uygulamanınkiyle aynı olsun. */
  'smFromDocs', 'SM_WS_COLS', 'SM_ATH_SUBS', 'SM_ATH_LOGS', 'smIsDel',
  'athDayLoad', 'athLoadSum', 'athTrend', 'athLoadWindows', 'athACWR', 'weekMono', 'monoCtx', 'monoRolling', 'acwrZoneOf', 'getAthleteRisks', 'athWellnessVal',
  'wellReadiness', 'wellFatigue', 'painEntries'];

function build() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'manifest.json'), 'utf8')).filter(p => p.startsWith('app/'));
  const decl = new Map();
  manifest.forEach((p, fi) => {
    const code = fs.readFileSync(path.join(ROOT, 'src', p), 'utf8');
    const ast = parser.parse(code, { sourceType: 'script', plugins: ['jsx'] });
    ast.program.body.forEach(n => {
      let names = [];
      if (n.type === 'FunctionDeclaration') names = [n.id.name];
      else if (n.type === 'VariableDeclaration') names = n.declarations.map(d => d.id && d.id.name).filter(Boolean);
      names.forEach(nm => decl.set(nm, { file: p, fi, node: n, src: code.slice(n.start, n.end) }));
    });
  });
  const seen = new Map(), q = WANT.slice();
  while (q.length) {
    const nm = q.shift();
    if (seen.has(nm)) continue;
    const d = decl.get(nm);
    if (!d) throw new Error('src/app içinde tanım yok: ' + nm);
    seen.set(nm, d);
    const ast = parser.parse(d.src, { sourceType: 'script', plugins: ['jsx'] });
    trav(ast, {
      ReferencedIdentifier(pp) {
        const n = pp.node.name, b = pp.scope.getBinding(n);
        if (b && !b.scope.path.isProgram()) return;    // yerel ad
        if (decl.has(n) && !seen.has(n)) q.push(n);
      },
    });
  }
  // Aynı bildirim birden çok adı taşıyabilir: bir kez, src'deki sırayla.
  const nodes = [...new Set([...seen.values()])].filter((d, i, a) => a.findIndex(x => x.node === d.node) === i)
    .sort((a, b) => a.fi - b.fi || a.node.start - b.node.start);
  const names = [...seen.keys()].sort();
  const head = [
    '/* ÜRETİLMİŞ DOSYA — elle düzenleme. Kaynak: src/app (' + [...new Set(nodes.map(d => d.file))].join(', ') + ').',
    '   Yeniden üret: node tools/applib.js (bkz. orada). CI: node tools/applib.js --check. */',
    '/* eslint-disable */',
  ].join('\n');
  return head + '\n\n' + nodes.map(d => '// ' + d.file + '\n' + d.src).join('\n\n') + '\n\nmodule.exports = { ' + names.join(', ') + ' };\n';
}

const want = build();
if (process.argv.includes('--check')) {
  const have = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (have !== want) {
    console.error('functions/import/applib.js src/app ile uyumsuz: `node tools/applib.js` çalıştırıp dosyayı commit\'le.');
    process.exit(1);
  }
  console.log('functions/import/applib.js src/app ile aynı');
} else {
  fs.writeFileSync(OUT, want);
  console.log('functions/import/applib.js yazıldı');
}
