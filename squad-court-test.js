/* KADRO SAHASI SINAMASI — src/app/432-squad-court.jsx. Kadro uydurmadır.
   Çalıştırma:  node squad-court-test.js */
const { loadApp } = require('./tools/load-app.js');
const A = loadApp(['courtZones', 'courtDrop', 'SAHA_POS']);
let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  console.log(`  ${ok ? 'GEÇTİ' : 'KALDI'}  ${name}${ok ? '' : `\n          beklenen ${JSON.stringify(want)}\n          çıkan    ${JSON.stringify(got)}`}`);
}
const R = o => Object.entries(o).map(([id, position]) => ({ a: { id, position } }));
const Z = (rows, court) => { const z = A.courtZones(rows, court); return ['g', 'l', 'c', 'r', 'rest'].map(k => z[k].map(r => r.a.id).join('')).join('|'); };
const S = n => n && ['g', 'l', 'c', 'r'].map(k => n[k].join('')).join('|');
const sq = R({ a: 'Guard', b: 'PG', d: 'Forward', e: 'SF', f: 'PF', h: 'C', i: 'Center', j: '' });
const ids = { g: ['a', 'b'], l: ['d', 'e'], c: ['h', 'i'], r: ['f'] };

check('düzen yokken: Forward ikiye bölünür, eski kısaltmalar tanınır, pozisyonsuz ayrı durur', Z(sq), 'ab|de|hi|f|j');
check('kayıtlı düzen sırayı ve kanadı belirler', Z(sq, { g: ['b', 'a'], l: ['f'], c: ['i', 'h'], r: ['e', 'd'] }), 'ba|f|ih|ed|j');
check('düzende olmayan sporcu kendi bölgesinin sonuna, Forward az olan kanada eklenir', Z(sq, { g: ['b'], l: ['f', 'e'], c: [], r: [] }), 'ba|fe|hi|d|j');
check('pozisyonu profilden değişen, silinen ve iki kez yazılan kimlik düzeni bozmaz', Z(sq, { g: ['a', 'h', 'x', 'a'], l: ['d'], c: ['i'], r: ['e', 'f', 'd'] }), 'ab|d|ih|ef|j');
check('bozuk düzen kaydı yok sayılır', Z(sq, { g: 'ab', l: null }), 'ab|df|hi|e|j');

check('aynı bölgede kartın üstüne bırakınca ikisi yer değiştirir', S(A.courtDrop(ids, 'a', 'g', { over: 'b' })), 'ba|de|hi|f');
check('iki kanat arasında da yer değiştirir', S(A.courtDrop(ids, 'd', 'r', { over: 'f' })), 'ab|fe|hi|d');
check('başka pozisyondaki kartın üstüne: önüne girer, öteki yerinde kalır', S(A.courtDrop(ids, 'a', 'c', { over: 'i' })), 'b|de|hai|f');
check('boş yere: verilen sıraya girer', S(A.courtDrop(ids, 'd', 'r', { i: 1 })), 'ab|e|hi|fd');
check('aynı bölgede boş yere: sırası değişir', S(A.courtDrop(ids, 'a', 'g', { i: 1 })), 'ba|de|hi|f');
check('pozisyonsuz sporcu sahaya alınır', S(A.courtDrop(ids, 'j', 'c', { i: 0 })), 'ab|de|jhi|f');
check('yeri değişmeyen ya da geçersiz bırakma yazılmaz', [A.courtDrop(ids, 'a', 'g', { i: 0 }), A.courtDrop(ids, 'a', 'g', { over: 'a' }), A.courtDrop(ids, 'a', 'x', { i: 0 })], [null, null, null]);
check('girdi listeleri değişmez', S(ids), 'ab|de|hi|f');

console.log(`\n${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
