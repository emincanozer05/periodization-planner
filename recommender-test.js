/* ═══════════════════════════════════════════════════════════════════════════
   EGZERSİZ ÖNERİ MOTORU SINAMASI — src/app/408-exercise-recommender.jsx

   index.html'deki betiğin kendisi yüklenir (tools/load-app.js). Sporcular ve değerler uydurmadır.

   Çalıştırma:  node recommender-test.js
   ═══════════════════════════════════════════════════════════════════════════ */
const { loadApp } = require('./tools/load-app.js');
const A = loadApp(['rxRecommend', 'rxReadings', 'RX_RULES', 'RX_SRC', 'RX_CFG', 'RX_METRICS', 'MV_CATS', 'ATP_QUALITIES', 'setLang']);
A.setLang('tr');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  ok ? pass++ : fail++;
  console.log(`  ${ok ? 'GEÇTİ' : 'KALDI'}  ${name}${!ok && detail !== undefined ? '\n          ' + JSON.stringify(detail) : ''}`);
}
const group = t => console.log('\n── ' + t);

const REF = '2026-06-30';
const T = (date, o) => ({ id: date, date, ...o });
const ath = (o) => ({ id: 'x', name: 'X', tests: [], days: {}, injuries: [], ...o });
const ex = (name, type, subType, o) => ({ id: name, name, type, subType, ...o });
const LIB = [
  ex('Knee to Wall Ankle Mobility', 'Mobility', 'Ankle'), ex('Calf Raise', 'Accessory', 'Calf'), ex('Tibialis Raise', 'Accessory', 'Tibialis'),
  ex('Goblet Squat', 'Knee Dominant', 'Squat', { difficulty: 'Level 1' }), ex('Back Squat', 'Knee Dominant', 'Squat', { difficulty: 'Level 2' }),
  ex('Bulgarian Split Squat', 'Knee Dominant', 'Split Squat'), ex('Step-up', 'Knee Dominant', 'Step-up'),
  ex('Box Jump', 'Plyometric', 'Jump', { dir: 'Vertical' }), ex('Broad Jump', 'Plyometric', 'Jump', { dir: 'Forward' }), ex('Depth Jump', 'Plyometric', 'Jump', { dir: 'Vertical' }),
  ex('Pogo Hop', 'Plyometric', 'Hop'), ex('Hang Clean', 'Olympic Lift', 'Clean', { difficulty: 'Level 3' }), ex('Kettlebell Swing', 'Hip Dominant', 'Swing'),
  ex('Trap Bar Deadlift', 'Hip Dominant', 'Deadlift'), ex('10 m Sprint Start', 'Multi-Directional Speed', 'Acceleration'), ex('Stick Landing', 'Motor Control', 'Landing Mechanics'),
  ex('', 'Mobility', 'Ankle'), ex('Active', 'Mobility', 'Ankle'), ex('Bilinmeyen Hareket', '', ''), ex('box  jump', 'Plyometric', 'Jump'),
];
const team = [40, 41, 42, 43, 44, 45].map((c, i) => ath({ id: 't' + i, tests: [T('2026-06-10', { cmj: String(c), dropJump: String(2 + i / 10) })] }));
const run = (a, lib, mates) => A.rxRecommend(ath(a), mates || team, lib || LIB, REF);
const ids = r => r.needs.map(n => n.rule.id);
const names = r => r.needs.flatMap(n => n.picks.map(p => p.name));
const OK_SCREEN = { ankleDF: { right: '42', left: '41' }, ohs: { score: '2', problems: [] } };

group('Tablo tutarlılığı');
const metrics = new Set(A.RX_METRICS.map(m => m.id)), quals = new Set(A.ATP_QUALITIES.map(q => q.id));
check('her kuralın ölçümü tanımlı', A.RX_RULES.every(r => r.m.every(m => metrics.has(m))));
check('her ölçüm bir kurala bağlı', A.RX_METRICS.every(m => A.RX_RULES.some(r => r.m.includes(m.id))));
check('her nitelik Atletik Profil\'de var', A.RX_RULES.every(r => r.q.every(q => quals.has(q))), A.RX_RULES.flatMap(r => r.q.filter(q => !quals.has(q))));
check('her kaynak tanımlı ve DOI taşıyor', A.RX_RULES.every(r => r.src.every(k => A.RX_SRC[k] && /^10\./.test(A.RX_SRC[k].doi))));
const badWant = A.RX_RULES.flatMap(r => r.want.filter(([c, t, , d]) => { const k = A.MV_CATS.find(x => x.k === c); return !k || (t && !k.types.some(x => x[0] === t)) || (d && !k.dirs.some(x => x[0] === d)); }));
check('aranan her hareket kütüphane sınıflamasında var', !badWant.length, badWant);

group('Test okuma');
let a = { tests: [T('2026-05-01', { ...OK_SCREEN, ankleDF: { right: '28', left: '36' } }), T('2026-06-20', { cmj: '43', ankleDF: { right: '', left: '' } })] };
check('son testte ölçülmeyen bulgu önceki testten korunur', ids(run(a)).includes('ankle'), ids(run(a)));
check('gelecekteki test okunmaz', !A.rxReadings(ath({ tests: [T('2026-07-05', { cmj: '30' })] }), REF).cmj);
let r = run({ tests: [T('2025-10-01', { ankleDF: { right: '25', left: '25' } })] });
check('180 günden eski test karar vermez, yeniden ölçülecekler arasındadır', !r.needs.length && r.old.length === 1, r.needs);
r = run({});
check('test yoksa öneri yok, eksikler listelenir', !r.needs.length && r.tested === 0 && r.missing.length > 5);
check('0/3 tarama puanı okunur', ids(run({ tests: [T('2026-06-20', { ohs: { score: '0', problems: [] } })] })).includes('squatPattern'));

group('Yorumlama');
a = { tests: [T('2026-06-20', { ...OK_SCREEN, cmj: '34' })] };
r = run(a);
check('takımın gerisindeki CMJ sıçrama ihtiyacı doğurur', ids(r)[0] === 'jump', ids(r));
check('5 takım arkadaşından azıyla karşılaştırma yapılmaz', !run(a, LIB, team.slice(0, 4)).needs.length);
check('ölçüm hatası içindeki düşüş (3,5 cm) bulgu değildir', !run({ tests: [T('2026-04-20', { cmj: '46.5' }), T('2026-06-20', { cmj: '43' })] }).needs.length);
check('ölçüm hatasını aşan düşüş (4 cm) bulgudur', ids(run({ tests: [T('2026-04-20', { cmj: '47' }), T('2026-06-20', { cmj: '43' })] })).includes('jump'));
r = run({ tests: [T('2026-05-20', { cmj: '46' }), T('2026-06-20', { cmj: '34' })] });
check('aşırı değişim önce ölçüm kontrolü ister', r.needs[0].conf < 3 && r.needs[0].doubts.some(d => /ölçümü tekrarla/.test(d)), r.needs[0].doubts);
r = run({ tests: [T('2026-06-20', { cmj: '34', dropJump: '1.2', ankleDF: { right: '28', left: '30' } })] });
check('en çok iki öncelik; biri hareket, biri performans', r.needs.length === 2 && r.needs.filter(n => n.rule.mv).length === 1 && r.later.length === 1, ids(r));
r = run({ tests: [T('2026-06-20', { ...OK_SCREEN, cmj: '43' })], trainingProfile: { qualities: { acceleration: { priority: 'high' } } } });
check('koçun Yüksek önceliği test bulgusu olmadan da listelenir ve öyle söylenir', ids(r)[0] === 'accel' && r.needs[0].coach && r.needs[0].conf === 1, ids(r));

group('Egzersiz seçimi');
a = { tests: [T('2026-06-20', { ...OK_SCREEN, cmj: '34' })] };
r = run(a);
check('aynı girdi aynı öneriyi verir', JSON.stringify(names(r)) === JSON.stringify(names(run(a))) && JSON.stringify(names(r)) === JSON.stringify(names(run(a, [...LIB].reverse().filter(e => e.name !== 'box  jump')))), names(r));
check('her hareket türünden en çok bir egzersiz, en çok dört', new Set(r.needs[0].picks.map(p => p.slot)).size === r.needs[0].picks.length && r.needs[0].picks.length <= 4);
check('dikey sıçrama yatayın önünde', names(r).includes('Box Jump') && !names(r).includes('Broad Jump'), names(r));
check('adsız, belirsiz, türsüz ve tekrar kayıtlar atlanır', r.skip.vague === 2 && r.skip.untyped === 1 && r.skip.dup === 1, r.skip);
check('her seçimin gerekçesi var', r.needs.every(n => n.picks.every(p => p.why.length)));
const day = d => ({ sessions: [{ blocks: [{ exercises: [{ name: 'Goblet Squat' }] }] }] });
const used = n => { const o = {}; for (let i = 0; i < n; i++) o['2026-06-' + String(10 + i).padStart(2, '0')] = day(); return o; };
const sq = [ex('Air Squat', 'Knee Dominant', 'Squat'), ex('Goblet Squat', 'Knee Dominant', 'Squat')];
check('tanıdık egzersiz öne geçer', names(run({ ...a, days: used(2) }, sq))[0] === 'Goblet Squat');
check('28 günde 6+ kez yapılan geri düşer', names(run({ ...a, days: used(7) }, sq))[0] === 'Air Squat');
check('kütüphanede karşılığı yoksa uydurulmaz, eksik söylenir', !names(run(a, [LIB[0]])).length && run(a, [LIB[0]]).needs[0].gaps.length > 0);

group('Güvenlik');
const lower = /Squat|Jump|Hop|Step-up|Clean/;
r = run({ ...a, constraintTags: ['knee'] });
check('diz kısıtı squat, tek bacak ve sıçramayı kapatır', !names(r).some(n => lower.test(n)) && r.needs[0].blocked.length > 0, names(r));
check('asıl hareketler kapalıysa kalanlar dolaylı diye işaretlenir', r.needs[0].indirect && !run(a).needs[0].indirect);
r = run({ ...a, wellness: [{ date: REF, pain: { knee: 3 } }] });
check('bugünkü şiddetli diz ağrısı kapatır', !names(r).some(n => lower.test(n)), names(r));
r = run({ ...a, injuries: [{ id: 'i', date: '2026-06-25', location: 'Diz', status: 'Active' }] });
check('kısıt metni yazılmamış etkin diz sakatlığı da kapatır', !names(r).some(n => lower.test(n)), names(r));
r = run({ ...a, injuries: [{ id: 'i', date: '2026-06-01', actualReturn: '2026-06-15', location: 'Diz' }] });
check('dönüşü yapılmış sakatlık kapatmaz', names(r).length > 0);
r = run({ ...a, injuries: [{ id: 'i', date: '2026-06-25', location: '', type: '' }] });
check('bölgesi okunamayan etkin sakatlıkta öneri durur', r.stop && !names(r).length);
r = run({ ...a, injuries: [{ id: 'i', date: '2026-06-25', location: 'El bileği', restrictions: 'goblet yok' }] });
check('sakatlık kısıtındaki kelime egzersizi eler', !names(r).includes('Goblet Squat') && names(r).length > 0, names(r));
r = run(a, LIB.map(e => e.name === 'Box Jump' ? { ...e, contra: ['shoulder'] } : e));
check('ilgisiz kontrendikasyon elemez', names(r).includes('Box Jump'));
r = run({ tests: [T('2026-06-20', { ...OK_SCREEN, ankleDF: { right: '28', left: '29' } })], constraintTags: ['ankle'] });
check('ayak bileği kısıtında bilek egzersizleri de kapanır', !names(r).length, names(r));
r = run({ tests: [T('2026-06-20', { ...OK_SCREEN, ten: 1 })], trainingProfile: { qualities: { acceleration: { priority: 'high' } } }, constraintTags: ['hamstring'] });
check('arka bacak kısıtı sprinti kapatır', !names(r).includes('10 m Sprint Start'), names(r));
r = run({ tests: [T('2026-06-20', { cmj: '34' })] });
check('hareket taraması yoksa ileri düzey egzersiz önerilmez', !names(r).some(n => /Hang Clean|Depth/.test(n)) && r.needs[0].blocked.some(b => b.name === 'Depth Jump'), names(r));
check('tarama uygunsa ileri düzey açılır', names(run(a)).includes('Hang Clean'), names(run(a)));

group('İngilizce');
A.setLang('en');
const en = A.rxRecommend(ath(a), team, LIB, REF).needs;
check('gerekçe, doz ve değişim metinlerinde Türkçe kalmaz', en.length > 0 && !/[çğışİ]/.test(JSON.stringify(en.map(n => [n.evidence, n.doubts, n.dose, n.picks.map(p => p.why)]))));

console.log(`\n${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
