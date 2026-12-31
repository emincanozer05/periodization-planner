/* ATLETİK KART SINAMASI — src/app/298-athletic-card.jsx. Kadro ve değerler uydurmadır.
   Çalıştırma:  node athletic-card-test.js */
const fs = require('fs'), path = require('path');
const { loadApp } = require('./tools/load-app.js');
const A = loadApp(['AC_CFG', 'AC_TIERS', 'AC_NONE', 'AC_ITEMS', 'AC_QUALS', 'AC_PRINT_CSS', 'acItems', 'acValues', 'acBuild', 'acCards', 'acCardOf', 'acScore', 'acTier', 'acStars',
  'acSvg', 'acPrintHtml', 'acVal', 'setLang', 'fmt', 'addD', 'today']);
A.setLang('tr');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  ok ? pass++ : fail++;
  console.log(`  ${ok ? 'GEÇTİ' : 'KALDI'}  ${name}${!ok && detail !== undefined ? '\n          ' + JSON.stringify(detail) : ''}`);
}
const D = n => A.fmt(A.addD(A.today, n));
const BAT = ['cmj', 'sprint', 'tTest', 'ift3015', 'pullUp', 'backSquat'];
/* k: ortalamadan kaç adım iyi (sprint ve T-Test'te daha kısa süre). */
const T = (k, o) => ({ id: 't', date: D(-5), battery: BAT, weight: '80', cmj: String(40 + 2 * k), sprint20m: { time: String(3 - .1 * k) }, tTest: String(10 - .2 * k), ift3015: { vift: String(19 + k) }, ...o });
const ath = (id, k, position, o) => ({ id, name: 'Sporcu ' + id, position, tests: [T(k, o)] });
const score = (c, q) => c.quals.find(x => x.q.id === q).score;
const by = (cs, id) => cs.find(c => c.a.id === id);

/* --- puan --- */
const five = [-2, -1, 0, 1, 2].map((k, i) => ath('s' + i, k, 'Guard'));
let cs = A.acCards(five, []);
check('tam ortalama 70 puandır', by(cs, 's2').score === 70 && by(cs, 's2').quals.every(x => x.score === null || x.score === 70), by(cs, 's2').quals.map(x => x.score));
check('süre testinde kısa süre iyidir', score(by(cs, 's4'), 'speed') > 80 && score(by(cs, 's0'), 'speed') < 60 && score(by(cs, 's4'), 'speed') === score(by(cs, 's4'), 'jump'));
check('sıralama değerlerle aynı', cs.map(c => c.score).every((v, i, a) => !i || v > a[i - 1]), cs.map(c => c.score));
check('genel puan, özellik puanlarının ortalamasıdır', cs.every(c => { const p = c.quals.map(x => x.score).filter(x => x != null); return c.score === Math.round(p.reduce((s, x) => s + x, 0) / p.length); }));
check('puan 40–99 arasında kalır', A.acScore(9) === 99 && A.acScore(-9) === 40 && A.acScore(0) === 70);
check('renk: 75 altın, 74 gümüş, 65 gümüş, 64 bronz', [75, 74, 65, 64].map(s => A.acTier(s).id).join() === 'gold,silver,silver,bronze' && A.acTier(null) === null);
check('yıldızlar puanla artar', [40, 55, 65, 75, 85].map(A.acStars).join() === '1,2,3,4,5' && A.acStars(null) === 0);

/* --- pozisyon --- */
const mix = [ath('g1', 2, 'Guard'), ath('g2', 2, 'PG'), ath('g3', 2, 'Guard'), ath('c1', -1, 'Center'), ath('c2', -1, 'Center'), ath('c3', -1, 'Center')];
cs = A.acCards(mix, []);
check('pozisyonuna göre ortalama olan pivot, yalnız takıma göre okunandan yüksek alır', (() => {
  const lone = A.acCards(mix.map(a => ({ ...a, position: '' })), []);
  return by(cs, 'c1').score > by(lone, 'c1').score && by(cs, 'g1').score < by(lone, 'g1').score && by(cs, 'g1').score > by(cs, 'c1').score;
})());
check('PG ile Guard aynı pozisyondur', by(cs, 'g1').score === by(cs, 'g2').score && by(cs, 'g1').quals[0].ms[0].posMean === 44);
check("pozisyonda 3'ten az sporcu varsa yalnız takıma bakılır", by(A.acCards([...mix.slice(0, 5), ath('f1', 0, 'Forward')], []), 'f1').quals[0].ms[0].posMean === null);

/* --- eksik veri --- */
check("takımda 4'ten az sporcunun yaptığı ölçüm puanlanmaz", A.acCards(five.slice(0, 3), []).every(c => c.score === null && c.tier === null && c.quals.every(x => x.score === null)));
const thin = { ...ath('x', 2, 'Guard'), tests: [T(2, { battery: ['cmj', 'sprint'] })] };
let x = by(A.acCards([...five, thin], []), 'x');
check('üçten az özellikte renk ve genel puan yok, özellik puanı var', x.score === null && x.tier === null && x.done === 2 && score(x, 'jump') > 70);
check('bataryadan çıkarılan testin kalan değeri okunmaz', score(x, 'agil') === null && score(x, 'end') === null);
check('herkes aynıysa 70', A.acCards([1, 2, 3, 4].map(i => ath('e' + i, 0, 'Guard')), []).every(c => c.score === 70));
const V = (tests, ref) => A.acValues({ id: 'v', tests }, A.acItems([]), ref || D(0));
check('en son dolu sonuç geçerli', V([T(0, { date: D(-40) }), T(0, { date: D(-5), cmj: '', tTest: '9' })]).cmj === 40 && V([T(0, { date: D(-40) }), T(0, { date: D(-5), tTest: '9' })]).tt === 9);
check('bir yıldan eski ve gelecekteki sonuç okunmaz', !Object.keys(V([T(0, { date: D(-400) }), T(0, { date: D(3) })])).length);
check('0 barfiks sonuçtur, boş alan değildir', V([T(0, { pullUp: { reps: '0' } })]).pu === 0 && V([T(0, { pullUp: { reps: '' } })]).pu === undefined);
check('kaldırış vücut ağırlığına bölünür; kilo yoksa okunmaz', V([T(0, { backSquat: { load: '120', reps: '1' } })]).sq === 1.5 && V([T(0, { weight: '', backSquat: { load: '120', reps: '1' } })]).sq === undefined,
  [V([T(0, { backSquat: { load: '120', reps: '1' } })]).sq, V([T(0, { weight: '', backSquat: { load: '120', reps: '1' } })]).sq]);
check('testi olmayan kadro', A.acCards([{ id: 'n', name: 'N' }], []).length === 0 && A.acCards([], []).length === 0);

/* --- test kaydının kartı --- */
const hist = { ...five[4], tests: [T(-2, { id: 'eski', date: D(-100) }), T(2)] };
const mates = five.slice(0, 4).map(a => ({ ...a, tests: [{ ...a.tests[0], date: D(-90) }] }));
const c0 = A.acCardOf(hist.tests[0], hist, [...mates, hist], []);
check('eski kaydın kartı o günkü değerle, takım arkadaşlarının o haftaki testiyle çıkar', c0.quals[0].ms[0].v === 36 && c0.quals[0].ms[0].n === 5 && c0.score < 65, [c0.score, c0.quals[0].ms[0].n]);
check('güncel kart yeni değerle', A.acCardOf(hist.tests[1], hist, [...mates, hist], []).score > 75);

/* --- çizim --- */
const evil = { ...five[4], name: '<b>"A" & B</b>', number: '7', position: 'Guard' }, card = by(A.acCards([...five.slice(0, 4), evil], []), 's4');
const svg = A.acSvg(card, { sport: 'Basketball', teamName: '<i>Takım</i>' }), pr = A.acPrintHtml(card, { sport: 'Basketball', teamName: '<i>Takım</i>' });
check('ad ve takım adı kaçışlanır', !/<b>|<i>T/.test(svg) && !/<b>"A"|<i>T/.test(pr) && svg.includes('&lt;'));
check('kartta puan, renk adı ve mevki var; tanımsız değer yok', svg.includes('>' + card.score + '<') && svg.includes('ALTIN') && svg.includes('GUARD') && !/undefined|NaN|null/.test(svg + pr));
check('sol üstte spor değil takımın adı yazar, uzun ad iki satıra bölünür', (() => {
  const t = n => A.acSvg(card, { sport: 'Basketball', teamName: n });
  return t('Atletron U18').includes('>ATLETRON U18<') && !/BASKETB/.test(t('Atletron U18') + t('')) && t('Örnek Spor Kulübü U18 Erkek').includes('>ÖRNEK SPOR<') && t('').includes('>ATLETİK KART<');
})());
check('puansız kart da çizilir', /—/.test(A.acSvg(x, {})) && !/undefined|NaN/.test(A.acSvg(x, {})));
A.setLang('en');
check('İngilizce', A.acSvg(card, {}).includes('GOLD') && A.acSvg(card, {}).includes('SCORE') && A.acVal(1.9, 's') === '1.90 s');
A.setLang('tr');
check('birimler Türkçe ondalıkla', A.acVal(1.9, 's') === '1,90 s' && A.acVal(1.25, '×') === '1,25×' && A.acVal(null, 's') === '—' && A.acVal(18.5, 'km/h') === '18,5 km/sa');

/* Kartın rengi puanı anlatır: Tema Seç'in çevirdiği renklerden biri kullanılırsa altın kart kulüp rengine döner. */
const W = (() => { const w = { localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  new Function('window', 'localStorage', 'document', 'self', 'globalThis', fs.readFileSync(path.join(__dirname, 'theme.js'), 'utf8')).call(w, w, w.localStorage, undefined, w, w); return w.ATL_THEME; })();
W.apply({ a: '#0055ff', g: '#101a33', s: '#cc0000' });
const all = cs.concat(A.acCards(five, []), x).map(c => A.acSvg(c, { sport: 'Basketball', teamName: 'Takım' })).concat(svg).join('');
check('seçilen tema kartı değiştirmez', W.doc('#1e1e1e') !== '#1e1e1e' && W.doc(all) === all && A.AC_TIERS.every(t => all.includes(t.main)));

console.log(`\n${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
