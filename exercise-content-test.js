/* Egzersiz kütüphanesi: adından içerik (472) ve ortak kütüphane (474).
   Çalıştırma:  node exercise-content-test.js */
const { loadApp } = require('./tools/load-app.js');
const A = loadApp(['exContentOf', 'exFill', 'exIsStub', 'exIsBlank', 'exNewCard', 'shxPayload', 'shxMerge', 'shxForget', 'shxSig']);
let pass = 0, fail = 0;
function check(name, ok, detail) { ok ? pass++ : fail++; console.log(`  ${ok ? 'GEÇTİ' : 'KALDI'}  ${name}${!ok && detail ? '\n          ' + detail : ''}`); }
const J = JSON.stringify;

console.log('\n── Adından içerik');
const want = {
  'Barbell Back Squat': { type: 'Knee Dominant', equipment: 'Barbell', liftSide: '1', liftImpl: '1' },
  '2DB Step Up': { type: 'Knee Dominant', dir: 'Forward', liftSide: '2', liftImpl: '2' },
  '1Leg 1Arm DB RDL': { liftSide: '2', liftImpl: '1' },
  'Counterbalance Squat': { type: 'Knee Dominant' },
  'Partner Push Jump Bilateral Landing (Linear)': { type: 'Plyometric', dir: 'Forward', liftSide: '1' },
  'Partner Push Jump Unilateral Landing (Lateral)': { dir: 'Lateral', liftSide: '2' },
  'Hang Power Clean': { type: 'Olympic Lift', equipment: 'Barbell' },
  'Standing 1Arm Cable Row': { type: 'Upper Body Pull', dir: 'Standing' },
  'Cable Shoulder External Rotation (90/90)': { type: 'Accessory' },
};
Object.keys(want).forEach(n => { const c = A.exContentOf(n), w = want[n];
  check(n, Object.keys(w).every(k => k === 'equipment' ? (c.equipment || []).includes(w[k]) : c[k] === w[k]), J(c)); });
check('tanınmayan ad da kategorisiz kalmaz', !!A.exContentOf('Zzyx Qwer').type);
check('boş ad: içerik yok, kart olduğu gibi', A.exContentOf('  ') === null && A.exFill({ id: 'x', name: '' }).type === undefined);

console.log('\n── Koçun yazdığı korunur');
const mine = { id: 'a', name: 'Barbell Back Squat', type: 'Knee Dominant', subType: 'Squat', difficulty: 'Level 3', muscle: ['Quads'] };
const f = A.exFill(mine);
check('dolu alan değişmez, boş alan dolar', f.difficulty === 'Level 3' && J(f.muscle) === '["Quads"]' && (f.equipment || []).includes('Barbell'), J(f));
check('ikinci kez çalışınca aynı nesne', A.exFill(f) === f);
check('koçun sonradan boşalttığı alan geri gelmez', A.exFill(Object.assign({}, f, { difficulty: '' })).difficulty === '');
check('yalnız adı olan kart hâlâ taslak sayılır', A.exIsStub(A.exNewCard('Goblet Squat')) && !A.exIsStub(Object.assign(A.exNewCard('Goblet Squat'), { purpose: 'not' })));

console.log('\n── Ortak kütüphane');
const own = [A.exFill(mine), A.exNewCard('Goblet Squat'), { id: 'b', name: '' }, Object.assign(A.exNewCard('Nordic Hamstring Curl'), { videoData: 'data:x', image: 'local:1' })];
const pub = A.shxPayload(own);
check('adsız kart ve cihaza özel dosya yayımlanmaz', pub.length === 3 && !/local:|data:x/.test(J(pub)), J(pub.map(e => e.name)));
const d0 = { exercises: [{ id: 'z', name: 'goblet  squat', type: 'Core', purpose: 'benim notum' }] };
const d1 = A.shxMerge(d0, pub);
check('eksikler eklenir, aynı adlı kendi kartı kalır', d1.exercises.length === 3 && d1.exercises[0] === d0.exercises[0], J(d1.exercises.map(e => e.name)));
check('ikinci kez birleştirmek hiçbir şey değiştirmez', A.shxMerge(d1, pub) === d1);
const pub2 = pub.map(e => Object.assign({}, e, { difficulty: 'Level 1' }));
const edited = Object.assign({}, d1, { exercises: d1.exercises.map(e => e.name === 'Barbell Back Squat' ? Object.assign({}, e, { purpose: 'koçun notu' }) : e) });
const d2 = A.shxMerge(edited, pub2);
const by = n => d2.exercises.find(e => e.name === n);
check('sahibin düzenlemesi, dokunulmamış karta gelir', by('Nordic Hamstring Curl').difficulty === 'Level 1');
check('koçun düzenlediği kartın üstüne yazılmaz', by('Barbell Back Squat').purpose === 'koçun notu' && by('Barbell Back Squat').difficulty === 'Level 3');
const del = d1.exercises.find(e => e.name === 'Nordic Hamstring Curl');
const d3 = Object.assign({}, d1, A.shxForget(d1, del), { exercises: d1.exercises.filter(e => e !== del) });
check('koçun sildiği ortak kart geri gelmez', A.shxMerge(d3, pub) === d3, J(d3.exLibGone));
check('uygulamanın okuma göçünden geçen ortak kart "düzenlenmiş" sayılmaz', d1.exercises.filter(e => e.sh).every(e => A.shxSig(A.exFill(e)) === e.sh));
console.log(`\n${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
