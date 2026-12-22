/* ATLETİK PROFİL SINAMASI — src/app/409-athletic-report.jsx. Değerler uydurmadır.
   Çalıştırma:  node athletic-report-test.js */
const { loadApp } = require('./tools/load-app.js');
const A = loadApp(['ARP_GROUPS', 'TEST_INFO', 'arpHistory', 'arpRow', 'arpSummary', 'arpFmt', 'setLang']);
A.setLang('tr');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  ok ? pass++ : fail++;
  console.log(`  ${ok ? 'GEÇTİ' : 'KALDI'}  ${name}${!ok && detail !== undefined ? '\n          ' + JSON.stringify(detail) : ''}`);
}
const REF = '2026-06-30', items = A.ARP_GROUPS.flatMap(g => g.items), m = id => items.find(x => x.id === id);
const row = (id, vals, peers, dates) => A.arpRow(m(id), vals.map((v, i) => ({ v, date: (dates || ['2026-05-01', '2026-06-20'])[i + (dates ? 0 : 2 - vals.length)] })), peers || [], REF);
const CMJ = [40, 41, 42, 43, 44, 45], TEN = [1.80, 1.82, 1.84, 1.86, 1.88];

check('her satırın test açıklaması var', items.every(x => A.TEST_INFO[x.info] && A.TEST_INFO[x.info].tr.p), items.filter(x => !A.TEST_INFO[x.info]).map(x => x.id));
const h = A.arpHistory({ tests: [
  { date: '2026-05-01', cmj: '40', ankleDF: { right: '38', left: '31' }, ohs: { score: '0' } },
  { date: '2026-06-20', cmj: '43', ankleDF: { right: '', left: '' }, sprintSplits: { t5: '', t10: '1.9' } },
  { date: '2026-07-05', cmj: '60' }] }, REF);
check('gelecekteki test okunmaz', h.cmj.length === 2 && h.cmj[1].v === 43);
check('son testte boş kalan ölçüm öncekinden okunur, kısıtlı taraf alınır', h.ankle.length === 1 && h.ankle[0].v === 31 && h.ankle[0].side[0] === 38);
check('0/3 puanı ölçüm sayılır, boş alan sayılmaz', h.ohs[0].v === 0 && !h.five && !h.vift);

check('gruptan iyi: Güçlü', row('cmj', [50], CMJ).status === 'Güçlü');
check('sprintte düşük süre iyidir', row('ten', [1.7], TEN).status === 'Güçlü' && row('ten', [2.0], TEN).status === 'Zayıf');
check('5 sporcudan azıyla karşılaştırma yok', row('cmj', [50], CMJ.slice(0, 4)).z === null && row('cmj', [50], CMJ.slice(0, 4)).status === 'Karşılaştırma yok');
check('herkes aynıysa karşılaştırma yok', row('cmj', [50], [42, 42, 42, 42, 42]).z === null);
check('ayak bileği sınırla okunur', row('ankle', [34]).status === 'Kısıtlı' && row('ankle', [35]).status === 'Yeterli');
check('sağ–sol farkında yüksek değer kötüdür', row('asym', [12]).tone === 'low' && row('asym', [4]).tone === '');
check('tarama puanı: 1 düşük, 2 yeterli, 3 iyi', ['Düşük', 'Yeterli', 'İyi'].every((s, i) => row('ohs', [i + 1]).status === s));

check('CMJ: 3,5 cm belirsiz, 4 cm belirgin', row('cmj', [46.5, 43], CMJ).change.word === 'belirsiz' && row('cmj', [47, 43], CMJ).change.word === 'daha kötü');
check('sprintte 0,03 s belirsiz, 0,10 s daha hızlı', row('ten', [1.93, 1.90], TEN).change.word === 'belirsiz' && row('ten', [2.0, 1.9], TEN).change.word === 'daha hızlı');
check('gürültüsü bilinmeyen testte tek başına hüküm verilmez', row('rsi', [2.0, 2.6]).change.word === 'belirsiz');
check('aynı değer: Değişmedi; önceki yoksa değişim yok', row('cmj', [43, 43], CMJ).change.word === 'Değişmedi' && row('cmj', [43], CMJ).change === null);

const old = row('cmj', [60], CMJ, ['2025-10-01']);
let s = A.arpSummary([old, row('ten', [2.0], TEN), row('cmj', [47, 43], CMJ)]);
check('6 aydan eski sonuç özete girmez', old.old && s.best === null);
check('en zayıf ve en belirgin değişim bulunur', s.worst.m.id === 'ten' && s.moved.m.id === 'cmj');
s = A.arpSummary([row('cmj', [42.5], CMJ)]);
check('ortalama sporcuda zayıflık uydurulmaz', s.compared && !s.best && !s.worst && !s.moved);
check('birimler', A.arpFmt(1.9, 's') === '1,90 s' && A.arpFmt(12, '%') === '%12' && A.arpFmt(33, '°') === '33°' && A.arpFmt(18.5, 'km/h') === '18,5 km/sa');

console.log(`\n${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
