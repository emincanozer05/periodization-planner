/* ═══════════════════════════════════════════════════════════════════════════
   ÖNERİLEN EGZERSİZLER SINAMASI — src/app/605 (hesap motoru), 606 (ekran dili)

   index.html'deki betiğin kendisi (tools/load-app.js) yüklenir; sınanan kod koçun ekranındaki
   koddur. Sporcular, seanslar ve kartlar uydurmadır; tarihler sabittir, saatten bağımsızdır.
   Köşeli parantezdeki sayı, uygulama tarifindeki kabul testinin numarasıdır.

   Çalıştırma:  node strength-recommend-test.js
   ═══════════════════════════════════════════════════════════════════════════ */
const { loadApp } = require('./tools/load-app.js');
const A = loadApp(['strengthRecommend', 'srHistory', 'srCards', 'srSay', 'StrengthRecs', 'SR_SLOTS', 'SR_CFG', 'diBundle',
  'srPut', 'srTake', 'srTargets', 'srSetTarget', 'srWeekCount', 'srWeekTxt', 'srWeekState', 'migrate', 'srNextStrength', 'srOtherSay', 'srAdded', 'strengthRecheck', 'srApproveAsk', 'srMark', 'diMovePatterns', 'diTableToClipboard', 'diTableFromClipboard', 'phbRows', 'diUpdateReview', 'diReviewKey', 'diManualProgram',
  'mvTypes', 'mvLibFiling', 'ATP_CONSTRAINTS', 'fmt', 'addD', 'parseD']);
A.setLang('tr');

let pass = 0, fail = 0;
function check(name, ok, detail) {
  ok ? pass++ : fail++;
  console.log(`  ${ok ? 'GEÇTİ' : 'KALDI'}  ${name}${!ok && detail !== undefined ? '\n          ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`);
}
function group(t) { console.log('\n── ' + t); }

/* ---- Uydurma dünya ---- */
const DAY = '2026-03-12';                       // Perşembe; haftanın pazartesisi 9 Mart
const add = (k, n) => A.fmt(A.addD(A.parseD(k), n));
const K = 'Knee Dominant', H = 'Hip Dominant', P = 'Upper Body Push', Q = 'Upper Body Pull', C = 'Core';
const HP = 'Horizontal Push', VP = 'Vertical Push', HQ = 'Horizontal Pull', VQ = 'Vertical Pull';
const card = (id, name, type, subType, o) => ({ id, name, type, subType, equipment: ['Dumbbell'], difficulty: 'Level 1', overhead: false, ...o });
const LIB = [
  card('k1', 'Goblet Squat', K, 'Squat'), card('k2', 'Box Squat', K, 'Squat', { equipment: ['Barbell'] }),
  card('k3', 'Rear Foot Split Squat', K, 'Split Squat'), card('k4', 'Reverse Lunge', K, 'Lunge'),
  card('k5', 'Step Up to Plate Overhead Press', K, 'Step-up', { overhead: undefined }),
  card('h1', 'Dumbbell RDL', H, 'RDL'), card('h2', 'Hip Thrust', H, 'Hip Thrust', { equipment: ['Barbell'] }), card('h3', 'Kettlebell Swing', H, 'Swing', { equipment: ['Kettlebell'] }),
  card('p1', 'Floor Press', P, HP), card('p2', 'Bench Press', P, HP, { equipment: ['Barbell'] }), card('p3', 'Incline Push Up', P, HP, { equipment: ['Bodyweight'] }),
  card('p4', 'Seated Shoulder Press', P, VP, { overhead: true }), card('p5', 'Landmine Press', P, VP, { equipment: ['Landmine'], overhead: undefined }),
  card('q1', 'One Arm Row', Q, HQ), card('q2', 'Lat Pulldown', Q, VQ, { equipment: ['Cable'] }),
  card('c1', 'Dead Bug', C, 'Anti-Extension', { equipment: ['Bodyweight'] }), card('c2', 'Pallof Press', C, 'Anti-Rotation', { equipment: ['Cable'] }),
  card('c3', 'Side Plank', C, 'Anti-Lateral Flexion', { equipment: ['Bodyweight'] }),
  card('x1', 'Squat Jump', K, 'Squat'), card('x2', 'Box Jump', 'Plyometric', 'Jump'), card('x3', 'Chest Pass', 'Medicine Ball', 'Chest Pass'),
  card('x4', '10 m Sprint', 'Multi-Directional Speed', 'Acceleration'),
];
const R = (name, pattern, plane, sets, o) => ({ name, pattern, plane, sets: sets == null ? '3' : String(sets), reps: '8', load: '', ...o });
const ses = (rows, o) => ({ id: 's' + Math.abs(rows.length), name: 'Kuvvet', kind: 'sc', focus: ['Strength'], blocks: [{ name: 'Ana', exercises: rows }], ...o });
/* `days`: {tarih: seans | [seanslar]}. `rpe`: seansa RPE verilmiş günler. */
const ath = (days, o) => {
  const a = { id: 'a1', name: 'Sporcu', days: {}, srpeLog: [], wellness: [], injuries: [], tests: [], liftLog: [], ...o };
  Object.entries(days || {}).forEach(([k, s]) => { a.days[k] = { sessions: [].concat(s) }; });
  (a.rpe || []).forEach(d => a.srpeLog.push({ id: 'r' + d, date: d, scRPE: 7, scDuration: 60 }));
  return a;
};
const row = (id, type, exercise, o) => ({ id, type: type ? [type] : [], exercise: exercise || '', sets: '3', reps: '8', ...o });
const run = (a, o) => {
  const x = { ath: a, date: DAY, session: { focus: ['Strength'], name: 'Kuvvet' }, patterns: [], phases: [], cards: LIB, setup: {}, mates: [], ...o };
  return A.strengthRecommend({ ...x, bundle: x.bundle || A.diBundle(a, x.setup, x.date, { libMap: {}, teamDays: {} }) });
};
const slot = (r, id) => r.slots.find(s => s.id === id) || {};
const names = s => (s.picks || []).map(p => p.name);
const allNames = r => r.slots.flatMap(names);
const pain = (map, day) => ({ wellness: [{ id: 'w' + (day || DAY), date: day || DAY, painMap: map, readiness: 4 }] });
const prof = (hard, soft, q) => ({ trainingProfile: { constraints: { hard: (hard || []).map(id => ({ id })), soft: (soft || []).map(id => ({ id })) },
  qualities: Object.fromEntries(Object.entries(q || {}).map(([k, v]) => [k, { priority: v }])) } });
const D1 = add(DAY, -3), D2 = add(DAY, -7), D3 = add(DAY, -10);
const hLast = { [D1]: ses([R('Floor Press', P, HP), R('Goblet Squat', K, 'Squat'), R('Dumbbell RDL', H, 'RDL'), R('One Arm Row', Q, HQ), R('Side Plank', C, 'Anti-Lateral Flexion')]) };

group('Yön: son seansın tersi, geçmişin sırası');
{
  const r = run(ath(hLast, { rpe: [D1] })), p = slot(r, 'push');
  check('[1] son seans yatay itiş → dikey itiş, neden tarihli', p.state === 'pick' && p.dir === 'v' && p.why.code === 'last' && p.why.date === D1 && p.why.dir === 'h', p);
  check('çekiş, diz ve kalça da son seansın öbür yönüne döner', slot(r, 'pull').dir === 'v' && slot(r, 'knee').dir === 'uni' && slot(r, 'hip').dir === 'bridge', r.slots);
  check('beş patern de listede, sabit sırada', r.slots.map(s => s.id).join() === 'knee,hip,push,pull,core', r.slots.map(s => s.id));
  const two = run(ath({ [D3]: ses([R('Floor Press', P, HP)]), [D2]: ses([R('Seated Shoulder Press', P, VP)]), [D1]: ses([R('Goblet Squat', K, 'Squat')]) }));
  check('son seansta itiş yoksa en uzun süredir yapılmayan yön', slot(two, 'push').dir === 'h' && slot(two, 'push').why.code === 'longest' && slot(two, 'push').why.date === D3, slot(two, 'push'));
  const none = run(ath({}));
  check('geçmiş yoksa sabit sıra ve bunu söyler', slot(none, 'push').dir === 'h' && slot(none, 'push').why.code === 'no_history' && slot(none, 'push').picks[0].why.code === 'new', slot(none, 'push'));
  const core = run(ath({ [D2]: ses([R('Dead Bug', C, 'Anti-Extension'), R('Floor Press', P, HP)]), [D1]: ses([R('Side Plank', C, 'Anti-Lateral Flexion'), R('Floor Press', P, HP)]) }));
  check('core: hiç kullanılmamış tür öne geçmez', slot(core, 'core').dir === 'Anti-Extension', slot(core, 'core'));
}

group('Haftalık hedef (isteğe bağlı girdi)');
{
  const mon = '2026-03-09', wed = '2026-03-11', sat = '2026-03-14';
  const T = { 'push|h': { sets: 4 }, 'push|v': { sets: 2, max: 4 } };
  const a = ath({ [mon]: ses([R('Floor Press', P, HP, 4)]), [wed]: ses([R('Goblet Squat', K, 'Squat')]) }, { rpe: [mon, wed] });
  const p = slot(run(a, { targets: T }), 'push');
  check('[2] yatay 4/4, dikey 0/2 → dikey, yatay "hedef dolu"', p.dir === 'v' && p.week.gap === 2 && p.skipped.some(x => x.dir === 'h' && x.why.code === 'target_full'), p);
  const later = ath({ [mon]: ses([R('Floor Press', P, HP, 4)]), [sat]: ses([R('Seated Shoulder Press', P, VP, 2)]) }, { rpe: [mon] });
  const f = slot(run(later, { targets: T }), 'push');
  check('[3] sonraki seansta 2 dikey set yazılı → fazladan önerilmez', f.state === 'full' && !f.picks.length && f.skipped.length === 2, f);
  const ban = ath({ [mon]: ses([R('Floor Press', P, HP, 4)]) }, { rpe: [mon], ...prof(['no_overhead']) });
  const b = slot(run(ban, { targets: T }), 'push');
  check('[4] baş üstü yasağı, yatay dolu, dikey açık → uygun itiş yok, nedeni yazılı', b.state === 'none' && !b.picks.length && b.skipped.some(x => x.dir === 'v' && x.why.code === 'con' && x.why.id === 'no_overhead'), b);
  const u = ath({ [mon]: ses([R('Seated Shoulder Press', P, VP, 1)]) });
  const w = slot(run(u, { targets: T }), 'push');
  check('[13] kaydı olmayan seans varken haftalık açık yazılmaz, yön yine önerilir', w.state === 'pick' && w.dir === 'h' && w.why.code === 'last' && w.why.evidence === 'unknown' && w.week.gap === 4, w);
  const w2 = slot(run(ath({ [mon]: ses([R('Floor Press', P, HP, 3)]) }), { targets: T }), 'push');
  check('[13] kaydı olmayan yönün açığı null', w2.dir === 'v' && A.strengthRecommend && w2.why.code !== 'gap', w2);
  check('hedef yoksa ölçüt atlanır ve söylenir', run(a).notes.some(n => n.code === 'no_targets') && slot(run(a), 'push').week === null);
  const over = slot(run(ath({ [mon]: ses([R('Floor Press', P, HP, 4)]), '2026-02-20': ses([R('Seated Shoulder Press', P, VP, 3)]) }, { rpe: [mon] }), { targets: { ...T, 'push|v': { sets: 2, max: 2 } } }), 'push');
  check('doz haftalık üst sınıra sığmıyorsa kırpılmaz, söylenir', over.picks[0].dose.sets === '3' && over.picks[0].dose.issues.some(i => i.code === 'over_max'), over.picks);
}

group('Güvenlik kapısı');
{
  const no = run(ath(hLast, prof(['no_overhead'])));
  check('[5] baş üstü yasağında "Step Up to Plate Overhead Press" diz görevinde de çıkmaz', slot(no, 'knee').state === 'pick' && !allNames(no).includes('Step Up to Plate Overhead Press'), allNames(no));
  check('baş üstü işareti boş kart önerilmez, incelemeye ayrılır', slot(no, 'push').dir === 'h' && slot(no, 'push').review.some(x => x.name === 'Landmine Press' && x.why.code === 'no_mark'), slot(no, 'push'));
  for (const [t, w] of [['şiddet 1', pain({ 'Sol göğüs': 1 })], ['şiddet 3', pain({ 'Sağ göğüs': 3 })], ['serbest metin', { wellness: [{ id: 'w', date: DAY, areaOfPain: 'göğsümde batma var' }] }],
    ['bölgesiz gövde etiketi', { wellness: [{ id: 'w', date: DAY, pain: { trunk: 1 } }] }], ['bugün anket yok, dün göğüs', pain({ 'Sol göğüs': 1 }, add(DAY, -1))]]) {
    const r = run(ath(hLast, w));
    check(`[6] değerlendirilmemiş göğüs ağrısı (${t}): hiçbir öneri yok`, r.status === 'stopped' && !r.slots.length && /^chest/.test(r.stop.code), r);
  }
  const mus = run(ath(hLast, { ...pain({ 'Sol göğüs': 2 }), chestReview: { result: 'muscular', date: DAY } }));
  check('kas kaynaklı diye değerlendirilince yalnız itiş kapalı', slot(mus, 'push').state === 'none' && slot(mus, 'push').skipped.length === 2 && ['knee', 'hip', 'pull', 'core'].every(k => slot(mus, k).state === 'pick'), mus.slots);
  const ribs = run(ath(hLast, { ...pain({ 'Sol göğüs': 1, 'Sol kaburga': 3 }), chestReview: { result: 'muscular', date: DAY } }));
  check('… aynı ankette kaburga ağrısı varsa core da kapalı', slot(ribs, 'core').state === 'none', slot(ribs, 'core'));
  const old = run(ath(hLast, { ...pain({ 'Sol göğüs': 1 }), chestReview: { result: 'muscular', date: add(DAY, -2) } }));
  check('değerlendirmenin süresi geçtiyse yine durur', old.status === 'stopped', old.stop);

  const k2 = run(ath(hLast, pain({ 'Sol diz önü': 2 })));
  check('[7] diz ağrısı 2: diz yok, itiş ve çekiş var, neden yazılı', slot(k2, 'knee').state === 'none' && slot(k2, 'knee').skipped.every(x => x.why.code === 'pain' && x.why.region === 'knee') && slot(k2, 'push').state === 'pick' && slot(k2, 'pull').state === 'pick', slot(k2, 'knee'));
  check('ağrı şiddeti anketin kendi sözcüğüyle yazılır', A.srSay(slot(k2, 'knee').skipped[0].why, 'knee') === 'Diz ağrısı: orta', A.srSay(slot(k2, 'knee').skipped[0].why, 'knee'));
  const k1 = run(ath(hLast, pain({ 'Sol diz önü': 1 })));
  check('[7] diz ağrısı 1: önerilir, not taşır', slot(k1, 'knee').state === 'pick' && slot(k1, 'knee').picks.every(p => p.notes.some(n => n.code === 'pain_mild')), slot(k1, 'knee'));
  const k0 = run(ath(hLast, pain({ 'Sol diz önü': 0 })));
  check('şiddeti yazılmamış ağrı uygun sayılmaz', slot(k0, 'knee').state === 'none' && slot(k0, 'knee').skipped[0].why.code === 'pain_ungraded', slot(k0, 'knee'));
  const back = run(ath(hLast, pain({ 'Alt sırt / bel': 3 })));
  check('sırt ağrısı squat\'ı ve kalçayı kapatır, tek bacağı kapatmaz', slot(back, 'knee').dir === 'uni' && slot(back, 'hip').state === 'none', back.slots);
  /* Bugünkü tabloda diz satırı var: eski kural (diCoachOpenSet) paterni açardı. */
  const inst = run(ath(hLast, pain({ 'Sol diz önü': 2 })), { patterns: [row('knee_dominant', 'Squat', 'Goblet Squat'), row('knee_dominant', 'Lunge', '')] });
  check('[8] tabloya yazılmış satır ağrıyla kapanmış paterni öneriye açmaz', slot(inst, 'knee').state === 'none' && !slot(inst, 'knee').picks.length, slot(inst, 'knee'));
  const tag = run(ath(hLast, { constraintTags: ['shoulder'] }));
  check('koçun kalıcı kısıt etiketi kapatır', slot(tag, 'push').state === 'none' && slot(tag, 'push').skipped[0].why.code === 'standing', slot(tag, 'push'));

  const inj = o => ath(hLast, { injuries: [{ id: 'i', date: add(DAY, -5), ...o }] });
  check('aktif sakatlık, kısıt yazılmamış → bölgenin paternleri kapalı', slot(run(inj({ location: 'Diz' })), 'knee').skipped.every(x => x.why.code === 'injury'));
  check('aktif sakatlık, bölge de yok → öneri durur', run(inj({})).stop.code === 'injury_unknown');
  const txt = run(inj({ location: 'Omuz', restrictions: 'pulldown yok' }));
  check('sakatlık kısıtındaki sözcük eşleşen kartı çıkarır, metin nota yazılır', !allNames(txt).includes('Lat Pulldown') && txt.notes.some(n => n.code === 'injury_words'), txt.slots);
  check('dönen sakatlık kapatmaz', slot(run(inj({ location: 'Diz', actualReturn: add(DAY, -1) })), 'knee').state === 'pick');
  const con = run(ath(hLast, pain({ 'Sol el bileği': 1 })), { cards: LIB.map(c => c.id === 'c1' ? { ...c, contra: ['wrist'] } : c) });
  check('kartın kontrendike bölgesi ağrıyorsa o kart çıkar', !allNames(con).includes('Dead Bug'), allNames(con));
  check('anket gelmediyse liste durmaz, notu vardır', run(ath(hLast)).status === 'ok' && run(ath(hLast)).notes.some(n => n.code === 'no_survey') && !run(ath(hLast, pain({}))).notes.some(n => n.code === 'no_survey'));
}

group('Profil: öncelik ve kısıt');
{
  const squatDue = { [D1]: ses([R('Rear Foot Split Squat', K, 'Split Squat')]) };
  const pri = run(ath(squatDue, prof([], ['prefer_unilateral'])));
  check('[9] tek taraflı tercih: Split Squat önde', slot(pri, 'knee').picks[0].name === 'Rear Foot Split Squat' && slot(pri, 'knee').why.code === 'pri_uni', slot(pri, 'knee'));
  const ban = run(ath(squatDue, prof(['no_unilateral_load'], ['prefer_unilateral'])));
  check('[9] tek taraflı yüklenme yasağı eklenince düşer', slot(ban, 'knee').dir === 'bi' && !names(slot(ban, 'knee')).includes('Rear Foot Split Squat'), slot(ban, 'knee'));
  check('taraf bilgisi olmayan kart yasak varken incelemeye ayrılır', slot(ban, 'hip').state === 'none' && slot(ban, 'hip').review.length > 0, slot(ban, 'hip'));
  const old = { lower_body_strength: 'high', upper_body_strength: 'high', unilateral_strength: 'high' };
  check('eskiden kaydedilmiş öncelikler öneriyi değiştirmez', [hLast, squatDue].every(h =>
    JSON.stringify(run(ath(h, prof([], [], old)))) === JSON.stringify(run(ath(h, prof([], []))))));
  const tests = v => ({ tests: [{ id: 't', date: add(DAY, -20), cmj: v, rsi: v / 20 }] });
  check('[10] yalnız CMJ / RSI değişince sonuç aynı', JSON.stringify(run(ath(hLast, tests(28)))) === JSON.stringify(run(ath(hLast, tests(45)))));
  const bb = run(ath(hLast, prof(['no_barbell'])));
  check('barbell yasağı ekipmanı barbell olan kartı çıkarır', !allNames(bb).includes('Hip Thrust') && !allNames(bb).includes('Bench Press'), allNames(bb));
  const man = run(ath(hLast, { trainingProfile: { constraints: { hard: [{ id: 'limited_rom', note: 'omuz 90 derece' }, { id: 'no_jumping' }], soft: [] } } }));
  check('uygulanamayan kısıt listelenir; sıçrama kısıtı kuvveti ilgilendirmez', man.notes.filter(n => n.code === 'manual').length === 1, man.notes);
  const known = new Set(A.ATP_CONSTRAINTS.map(c => c.id));
  check('motorun andığı bütün kısıtlar profil listesinde var', ['no_overhead', 'no_barbell', 'no_machine', 'no_cable', 'no_heavy_load', 'no_bilateral_load', 'no_unilateral_load', 'prefer_unilateral', 'prefer_dumbbell', 'no_max_sprint', 'submax_sprint', 'limited_accel', 'no_jumping', 'no_high_impact_jump', 'limited_jumping', 'low_impact_only', 'limit_high_impact', 'no_contact', 'limited_contact'].every(id => known.has(id)));
}

group('Geçmişin kanıtı');
{
  const cards = A.srCards(LIB).list;
  const a = ath({ [D1]: ses([R('Floor Press', P, HP, 4), R('One Arm Row', Q, HQ, 3)]) }, { rpe: [D1], liftLog: [{ id: 'l', date: D1, ex: [{ k: '0.0.0', n: 'Floor Press', s: [[20, 8, 7], [20, 8, 8]] }] }] });
  const h = A.srHistory(a, null, DAY, cards)[0], fp = h.rows[0], rw = h.rows[1];
  check('[11] 4 setlik satırda 2 set kayıtlı → 2 yapıldı, 2 kayıt yok', fp.done === 2 && fp.missing === 2 && fp.evidence === 'log', fp);
  check('[11] kaydı girilmeyen satır "yapılmadı" değil "kayıt yok"', rw.done === 0 && rw.missing === 3 && rw.evidence === 'unknown', rw);
  const r2 = A.srHistory(ath({ [D1]: ses([R('Floor Press', P, HP, 4)]) }, { rpe: [D1] }), null, DAY, cards)[0];
  check('set kaydı yok, seans RPE\'si var → programdaki setler', r2.evidence === 'rpe' && r2.rows[0].done === 4 && r2.rows[0].missing === 0, r2);
  const r3 = A.srHistory(ath({ [D1]: ses([R('Floor Press', P, HP, 4)]) }), null, DAY, cards)[0];
  check('ikisi de yok → bilinmiyor, 0 yapıldı sayılmaz', r3.evidence === 'unknown' && r3.rows[0].missing === 4, r3);
  const warm = { [D1]: { ...ses([]), blocks: [{ name: 'Kuvvet', phases: ['ph_1', 'ph_2'], phaseNames: { ph_1: 'Hazırlık Bölümü', ph_2: 'Kuvvet Bloğu' }, exercises: [R('Dead Bug', C, 'Anti-Extension', 2, { phase: 'ph_1' }), R('Pallof Press', C, 'Anti-Rotation', 3, { phase: 'ph_2' })] }] } };
  const hw = A.srHistory(ath(warm), null, DAY, cards)[0];
  check('[12] hazırlık bölümündeki Dead Bug core sayımına girmez', hw.rows.length === 1 && hw.rows[0].name === 'Pallof Press', hw.rows);
  const prep = A.srHistory(ath({ [D1]: { ...ses([]), blocks: [{ name: 'Hazırlık Dönemi Kuvvet', exercises: [R('Floor Press', P, HP)] }] } }), null, DAY, cards)[0];
  check('"Hazırlık Dönemi Kuvvet" adlı blok ısınma sayılmaz', prep.rows.length === 1, prep);
  const w = run(ath(hLast), { phases: [{ id: 'p1', preset: 'prep', name: '' }], patterns: [row('core', 'Anti-Extension', 'Dead Bug', { phase: 'p1' })] });
  check('[12] taslağın hazırlık fazındaki core, core görevini doldurmaz', slot(w, 'core').state === 'pick' && !names(slot(w, 'core')).includes('Dead Bug'), slot(w, 'core'));
  const m = A.srHistory(ath({ [D1]: [ses([R('Floor Press', P, HP)], { kind: 'match' }), ses([R('Floor Press', P, HP)], { kind: 'tp' })] }), null, DAY, cards);
  check('maç ve saha antrenmanı kuvvet geçmişi değildir', m.length === 0, m);
}

group('Kapsam');
{
  const r = run(ath({}), { cards: LIB }), kept = A.srCards(LIB).list.map(c => c.name);
  check('[14] sıçrama, sağlık topu, sprint ve Swing aday bile olmaz', !kept.some(n => /Jump|Chest Pass|Sprint|Swing/.test(n)) && !allNames(r).some(n => /Jump|Swing|Sprint/.test(n)), kept);
  const boom = ['Trap Bar Jump', 'Single Leg Hop', 'Hang Clean', 'Dumbbell Snatch', 'Push Press', 'Skoru Sıçrama', 'Explosive Push Up'];
  const calm = ['Rebound Squat', 'Shoulder Press', 'Goblet Squat', 'Glute Bridge', 'Landmine Press'];
  const keep = A.srCards([...boom, ...calm].map((n, i) => card('b' + i, n, K, 'Squat'))).list.map(c => c.name);
  check('[14] diz/squat etiketli olsa da adı patlayıcı olan kart elenir, benzer adlar elenmez', keep.sort().join() === calm.sort().join(), keep);
  const ctx = (focus, name, kind) => run(ath(hLast), { session: { focus, name, kind } }).status;
  check('[15] kuvvet odağı olmayan seans: öneri yok, bölüm durur; maç ve test: bölüm yok', ctx(['Speed'], 'Hız') === 'other' && ctx(['Strength'], 'Maç', 'match') === 'hidden' && ctx(['Power'], 'Kuvvet & Güç') === 'other' && ctx([], 'Antrenman') === 'other'
    && !run(ath(hLast), { session: { focus: ['Speed'], name: 'Hız' } }).slots.length);
  check('odağı boş "Kuvvet" seansı: odağı seçin', ctx([], 'Kuvvet & Güç') === 'focus');
  const rec = { ath: ath(hLast), date: DAY, session: { focus: ['Speed'], name: 'Hız' }, patterns: [], phases: [], cards: LIB, setup: {}, bundle: null, mates: [] };
  check('[15] maçta ekran bileşeni hiçbir şey çizmez', A.StrengthRecs({ rec: { ...rec, session: { kind: 'match', name: 'Maç' } } }) === null);
  {
    /* 12 Mart perşembe; takımın üç seansı aynı gün, sayfa ilkiyle açılır. */
    const s = (name, focus, time, o) => ({ id: name + time, name, focus, time, ...o }), day = (...x) => ({ sessions: x });
    const act = s('Aktivasyon', ['Movement'], '17:30'), str = s('Kuvvet & Güç', ['Strength', 'Power'], '18:00'), bb = s('Basketbol', ['Technical / Tactical'], '18:45', { kind: 'tp' });
    const near = (days, own) => A.srNextStrength(days, { id: 'me', days: own }, DAY), open = { ...rec, session: act };
    const same = near({ [DAY]: day(act, bb, str), '2026-03-14': day(str) });
    check('aynı günün kuvvet seansı bulunur ve Kaynak program kutusu söylenir', same.date === DAY && same.name === 'Kuvvet & Güç' && /Aktivasyon/.test(A.srOtherSay({ ...open, next: same })) && /Aynı gün Kuvvet & Güç seansı var.*Kaynak program/.test(A.srOtherSay({ ...open, next: same })), A.srOtherSay({ ...open, next: same }));
    const later = near({ [DAY]: day(act, bb), '2026-03-14': day(act, str) });
    check('yoksa sıradaki kuvvet günü yazılır', later.date === '2026-03-14' && /Sıradaki kuvvet seansı: 14 Mar, Kuvvet & Güç\./.test(A.srOtherSay({ ...open, next: later })), A.srOtherSay({ ...open, next: later }));
    check('başkasına atanmış kuvvet seansı sayılmaz; kendi takvimindeki sayılır', near({ '2026-03-13': day({ ...str, athletes: ['x'] }) }) === null && near({}, { '2026-03-13': day(str) }).date === '2026-03-13' && near({ '2026-03-13': day({ ...str, athletes: ['x', 'me'] }) }).date === '2026-03-13');
    check('iki haftada kuvvet seansı yoksa bunu söyler', near({ '2026-03-27': day(str) }) === null && near(undefined) === null && /iki haftada kuvvet seansı yok/.test(A.srOtherSay({ ...open, next: null })));
  }
  const dup = [...LIB, card('p9', 'Floor Press', P, VP), card('p0', 'Floor Press', P, HP)];
  const d = run(ath({ [D1]: ses([R('Floor Press', P, HP)]) }), { cards: dup });
  check('[16] aynı adlı iki kart karışmaz: dikey olanın geçmişi yok', slot(d, 'push').dir === 'v' && slot(d, 'push').picks.filter(p => p.name === 'Floor Press').every(p => p.id === 'p9' && p.why.code === 'new'), slot(d, 'push').picks);
  check('[16] bir listede aynı ad iki kez çıkmaz', new Set(names(slot(run(ath({ [D1]: ses([R('Seated Shoulder Press', P, VP)]) }), { cards: dup }), 'push'))).size === names(slot(run(ath({ [D1]: ses([R('Seated Shoulder Press', P, VP)]) }), { cards: dup }), 'push')).length);
  const nt = run(ath({}), { cards: [{ id: 'z', name: 'Vertical Overhead Press', type: P, subType: '' }] });
  check('türü boş kartın türü addan tahmin edilmez', slot(nt, 'push').state === 'none' && slot(nt, 'push').untyped === 1, slot(nt, 'push'));
  check('yön tablosu kütüphanenin türlerini eksiksiz karşılar', A.SR_SLOTS.every(s => A.mvTypes(s.k).filter(t => t !== 'Swing').every(t => s.dirs.filter(x => x.types.includes(t)).length === 1)));
}

group('Taslak');
{
  const r = run(ath(hLast), { patterns: [row('upper_push', HP, 'Floor Press'), row('knee_dominant', '', '')] });
  check('yazılmış itiş yeniden önerilmez', slot(r, 'push').state === 'filled' && !slot(r, 'push').picks.length, slot(r, 'push'));
  check('boş diz satırı serbest görevdir', slot(r, 'knee').state === 'pick' && slot(r, 'knee').why.code === 'last', slot(r, 'knee'));
  const f = run(ath(hLast), { patterns: [row('upper_push', HP, '')] });
  check('yönü seçilmiş boş satır o yönde dolar', slot(f, 'push').dir === 'h' && slot(f, 'push').why.code === 'draft_dir', slot(f, 'push'));
}

group('Egzersiz ve doz');
{
  const v = (d, sets) => ({ [d]: ses([R('Seated Shoulder Press', P, VP, sets || 3, { load: '12 kg' })]) });
  const once = { ...v(add(DAY, -9)), [D1]: ses([R('Floor Press', P, HP)]) };
  const c = slot(run(ath(once)), 'push').picks[0];
  check('devamlılık: yöndeki son hareket 3 kereden az yapıldıysa ilk sırada', c.name === 'Seated Shoulder Press' && c.why.code === 'continue' && c.why.times === 1, c);
  check('doz sporcunun son dozu, kilosuyla', c.dose.src === 'own' && c.dose.sets === '3' && c.dose.load === '12 kg' && c.dose.date === add(DAY, -9), c.dose);
  const thrice = { ...v(add(DAY, -9)), ...v(add(DAY, -14)), ...v(add(DAY, -20)), [add(DAY, -40)]: ses([R('Landmine Press', P, VP)]), [D1]: ses([R('Floor Press', P, HP)]) };
  const t = slot(run(ath(thrice)), 'push').picks;
  check('28 günde 3 kez yapılınca sıra diğer harekete geçer', t[0].name === 'Landmine Press' && t[0].why.code === 'known' && t[1].name === 'Seated Shoulder Press', t);
  const mate = { ...ath({ [D2]: ses([R('Seated Shoulder Press', P, VP, 4, { load: '20 kg' })]) }), id: 'a2' };
  const m = slot(run(ath({ [D1]: ses([R('Floor Press', P, HP)]) }), { mates: [mate], cards: LIB.filter(x => x.id !== 'p5') }), 'push').picks[0];
  check('kendi dozu yoksa takımınki, kilosuz', m.dose.src === 'team' && m.dose.sets === '4' && m.dose.load === '', m.dose);
  const e = slot(run(ath({ [D1]: ses([R('Floor Press', P, HP)]) })), 'push').picks[0];
  check('ikisi de yoksa doz boş', e.dose.src === 'none' && !e.dose.sets, e.dose);
  const a = ath(v(add(DAY, -9), 5)), b = A.diBundle(a, {}, DAY, { libMap: {}, teamDays: {} });
  b.tier = { gecerli: 2 };
  const o = slot(run(a, { bundle: b, patterns: [row('upper_push', VP, '')] }), 'push').picks[0];
  check('kademe sınırını aşan doz kırpılmaz, söylenir', o.dose.sets === '5' && o.dose.issues.some(i => i.code === 'over_tier' && i.cap === 4), o.dose);
  const hard = run(ath(hLast), { bundle: b, cards: LIB.map(x => x.id === 'q2' ? { ...x, difficulty: 'Level 3' } : x) });
  check('zorluğu kademeyi aşan kart çıkar', !allNames(hard).includes('Lat Pulldown'), slot(hard, 'pull'));
  const kit = run(ath(hLast), { setup: { equipment: [{ id: 'dumbbell' }, { id: 'barbell', qty: 0 }] } });
  check('salonda olmayan ekipmanın kartı çıkar, vücut ağırlığı kalır', !allNames(kit).some(n => ['Hip Thrust', 'Bench Press', 'Lat Pulldown', 'Pallof Press'].includes(n)) && slot(kit, 'core').state === 'pick', allNames(kit));
  const sore = ath({ [add(DAY, -9)]: ses([R('Seated Shoulder Press', P, VP)]), [add(DAY, -12)]: ses([R('Landmine Press', P, VP)]), [D1]: ses([R('Floor Press', P, HP)]) },
    { wellness: [{ id: 'w1', date: add(DAY, -11), painMap: { 'Sol omuz': 2 } }] });
  const s = slot(run(sore), 'push').picks.find(p => p.name === 'Landmine Press');
  check('ertesi gün yeni ağrı yazılmışsa hareket not taşır', s && s.notes.some(n => n.code === 'pain_after' && n.region === 'shoulder'), s);
  const heavy = ath({ [add(DAY, -9)]: ses([R('Hip Thrust', H, 'Hip Thrust', 4, { reps: '3', load: '100 kg' })]) }, prof(['no_heavy_load']));
  check('ağır yüklenme yasağında ağır doz işaretlenir', slot(run(heavy, { patterns: [row('hip_dominant', 'Hip Thrust', '')] }), 'hip').picks[0].dose.issues.some(i => i.code === 'heavy'));
  check('en çok 1 ilk seçim + 2 seçenek', run(ath(hLast)).slots.every(x => x.picks.length <= 1 + A.SR_CFG.alternatives));
}

group('Haftalık hedef tablosu');
{
  /* DAY perşembe: hafta 9–15 Mart */
  const mon = '2026-03-09', wed = '2026-03-11', sat = '2026-03-14';
  const S = (team, own) => A.srTargets({ weekTargets: team }, { weekTargets: own });
  const m = S({ 'push|h': { sets: 6, max: 8 }, 'push|v': { sets: 8 }, 'pull|h': { max: 9 } }, { 'push|h': { sets: 10 }, 'push|v': { max: 5 } });
  check('sporcunun hedefi takımın satırının yerine geçer, takımın üst sınırı kalmaz', m['push|h'].sets === 10 && m['push|h'].max === null && m['push|h'].own, m);
  check('sporcuya yalnız üst sınır yazıldıysa hedef takımdan gelir', m['push|v'].sets === 8 && m['push|v'].max === 5 && m['pull|h'].sets === null && m['pull|h'].max === 9, m);
  check('bozuk ya da tanınmayan kayıt hedef sayılmaz', Object.keys(S({ 'push|h': { sets: 'çok' }, 'push|x': { sets: 4 }, 'pull|v': { sets: -3 }, 'hip|hinge': { sets: '' } }, null)).length === 0 && Object.keys(A.srTargets({}, {})).length === 0);
  let w = A.srSetTarget(undefined, 'push|v', 'sets', '8'); w = A.srSetTarget(w, 'push|v', 'max', '12');
  check('kutuya yazılan sayı kaydedilir; kutular boşalınca satır silinir', w['push|v'].sets === 8 && w['push|v'].max === 12 && !('sets' in A.srSetTarget(w, 'push|v', 'sets', '')['push|v'])
    && !Object.keys(A.srSetTarget(A.srSetTarget(w, 'push|v', 'sets', ''), 'push|v', 'max', '')).length, w);
  check('0 boş değildir; tanınmayan yön ve alan yazılmaz', A.srSetTarget({}, 'push|v', 'sets', '0')['push|v'].sets === 0 && !Object.keys(A.srSetTarget({}, 'push|q', 'sets', '4')).length && !Object.keys(A.srSetTarget({}, 'push|v', 'x', '4')).length);

  /* Kullanıcıya anlatılan örnek: pazartesi 6 set yatay, çarşamba 2 set dikey. */
  const a = ath({ [mon]: ses([R('Floor Press', P, HP, 6)]), [wed]: ses([R('Seated Shoulder Press', P, VP, 2)]) }, { rpe: [mon, wed] });
  check('hedef yokken son seansın öbür yönü: yatay', slot(run(a), 'push').dir === 'h');
  const t = slot(run(a, { targets: S({ 'push|h': { sets: 6 }, 'push|v': { sets: 8 } }) }), 'push');
  check('yatay 6/6, dikey 2/8 → dikey, "hedef dolu" yazar', t.dir === 'v' && t.week.gap === 6 && A.srSay(t.skipped[0].why, 'push') === 'Haftalık hedef dolu (6/6 set)', t);
  const both = slot(run(a, { targets: S({ 'push|h': { sets: 9 }, 'push|v': { sets: 8 } }) }), 'push');
  check('açık oranı büyük olan önce: 6/8 açık, 3/9 açığın önünde', both.dir === 'v' && both.why.code === 'gap' && /6 set açık \(8 set\)/.test(A.srSay(both.why, 'push')), both.why);
  check('hedefi yalnız bir yönde olan paternde açık kalan hedef öne geçer, dolunca öbür yön gelir', slot(run(a, { targets: S({ 'push|v': { sets: 8 } }) }), 'push').why.code === 'gap'
    && slot(run(a, { targets: S({ 'push|v': { sets: 2 } }) }), 'push').dir === 'h');
  const zero = slot(run(a, { targets: S({ 'push|h': { sets: 0 } }) }), 'push');
  check('0 yazılan yön önerilmez ve bunu söyler', zero.dir === 'v' && zero.skipped.some(x => x.dir === 'h' && x.why.code === 'target_zero'), zero);
  const cap = slot(run(a, { targets: S({ 'push|v': { sets: 8 }, 'push|h': { sets: 9, max: 6 } }) }), 'push');
  check('üst sınır hedeften küçükse üst sınırda durur', cap.skipped.some(x => x.dir === 'h' && x.why.code === 'max_full' && x.why.of === 6), cap.skipped);
  check('taslağa eklenen set haftaya sayılır', (() => { const d = [row('upper_push', VP, 'Seated Shoulder Press', { sets: '6' }), row('upper_push', '', '')];
    const p = slot(run(a, { targets: S({ 'push|h': { sets: 6 }, 'push|v': { sets: 8 } }), patterns: d }), 'push'); return p.state === 'full' && p.skipped.every(x => x.why.code === 'target_full'); })());

  /* Kaydı olmayan set */
  const u = ath({ [mon]: ses([R('Floor Press', P, HP, 3)]) });
  const q = slot(run(u, { targets: S({ 'push|h': { sets: 6 }, 'push|v': { sets: 6 } }) }), 'push');
  check('[13] kayıt eksikse açık kullanılmaz, geçmişe dönülür ve söylenir', q.dir === 'v' && q.why.code === 'last' && q.unsure.code === 'gap_unknown' && q.unsure.n === 3 && /kayıt yok/.test(A.srSay(q.unsure)), q);
  const mx = slot(run(ath({ [mon]: ses([R('Seated Shoulder Press', P, VP, 3)]), [wed]: ses([R('Floor Press', P, HP, 3)]) }), { targets: S({ 'push|v': { sets: 9, max: 5 } }) }), 'push').picks[0];
  check('üst sınırda kaydı olmayan set yapılmış sayılır: set boş yazılır', mx.dose.issues.some(i => i.code === 'over_max' && i.missing === 3) && mx.row.sets === '' && /kaydı olmayan 3 set/.test(A.srSay(mx.dose.issues[0])), mx.dose);

  /* Tablonun yazısı */
  const full = ath({ [mon]: ses([R('Floor Press', P, HP, 4)]), [sat]: ses([R('Floor Press', P, HP, 2)]) }, { rpe: [mon] });
  const wk = A.srWeekCount({ ath: full, date: DAY, patterns: [row('upper_push', HP, 'Floor Press', { sets: '3' })], phases: [], cards: LIB }), c = wk.of('push', 'h');
  check('haftanın sayıları: yapılan, tablodaki, sonraki günler', wk.monday === mon && wk.sunday === '2026-03-15' && c.done === 4 && c.draft === 3 && c.later === 2 && c.known === 9, c);
  check('satır yazısı kalanı söyler; kayıt eksikse "en çok" der', A.srWeekTxt(c, A.srWeekState(c, { sets: 12 })).join(' · ') === '4 yapıldı · 3 tabloda · 2 sonraki günlerde · 3 kaldı'
    && A.srWeekTxt({ ...c, missing: 1 }, A.srWeekState({ ...c, missing: 1 }, { sets: 12 }))[1] === 'en çok 3 kaldı' && A.srWeekTxt(wk.of('hip', 'hinge'), null)[0] === 'bu hafta set yok' && A.srWeekTxt(c, A.srWeekState(c, { sets: 12, max: 10 }))[1] === '1 kaldı', A.srWeekTxt(c, A.srWeekState(c, { sets: 12 })));
  const back = A.migrate(JSON.parse(JSON.stringify({ teams: [{ id: 'T', weekTargets: w, athletes: [{ id: 'a1', name: 'Örnek', weekTargets: { 'push|h': { sets: 4 } } }] }] }))).teams[0];
  check('hedefler kaydedilip okununca kalır; eski kayıt etkilenmez', back.weekTargets['push|v'].sets === 8 && back.athletes[0].weekTargets['push|h'].sets === 4 && !('weekTargets' in A.migrate({ teams: [{ id: 'T', athletes: [{ id: 'a1' }] }] }).teams[0]), back.weekTargets);
}

group('Ekle ve geri al');
{
  const a = ath({ [add(DAY, -9)]: ses([R('Seated Shoulder Press', P, VP, 3, { load: '12 kg', superset: 'A' }), R('Lat Pulldown', Q, VQ, 3, { superset: 'A' })]), ...hLast });
  const res = (inst, o) => run(a, { patterns: inst.patterns, phases: inst.phases, ...o });
  const pickOf = (r, id, i) => slot(r, id).picks[i || 0];
  const E = { patterns: [], phases: [] };
  const p = pickOf(res(E), 'push'), one = A.srPut(E, p), put = one.patterns[0];
  check('Ekle: egzersiz, tür ve sporcunun dozu tabloya yazılır', one.patterns.length === 1 && put.id === 'upper_push' && put.exercise === 'Seated Shoulder Press' && put.type[0] === VP && put.sets === '3' && put.load === '12 kg', put);
  check('[17] aynı öneri ikinci kez girmez (çift basış)', A.srPut(one, p) === null);
  check('[17] dolu paterne başka öneri de girmez (eski liste, ikinci cihaz)', A.srPut(one, pickOf(res(E), 'push', 1)) === null);
  check('[17] iki cihazdan gelmiş aynı öneri tabloda bir kez durur', A.diMovePatterns([put, { ...put }]).length === 1);
  const store = { id: 'T', indiv: { ai: {} } }; let team = store;
  const upd = (id, fn) => { team = { ...team, ...fn(team) }; };
  const press = () => A.diUpdateReview(store, upd, 'src', 'a1', DAY, prev => { const n = A.srPut(prev.instr || E, p); return n && { instr: n }; });
  press(); press();
  check('[17] eski hâli tutan iki art arda basış depoda tek satır bırakır', team.indiv.ai[A.diReviewKey('src', 'a1', DAY)].instr.patterns.length === 1);

  const mineRow = row_ => A.diMovePatterns([row_])[0];
  const coach = mineRow(row('knee_dominant', 'Squat', 'Goblet Squat', { note: 'yavaş in' }));
  const two = A.srPut({ patterns: [coach], phases: [] }, p);
  const back = A.srTake(two, p.rec);
  check('[17] Geri al yalnız o satırı siler', back.patterns.length === 1 && JSON.stringify(back.patterns[0]) === JSON.stringify(coach), back.patterns);
  check('olmayan öneriyi geri almak hiçbir şey yapmaz', A.srTake(back, p.rec) === null);
  check('elle değiştirilen satır anlaşılır, taşınan ya da kütüphaneye uyan satır değişmiş sayılmaz', !A.srAdded(two.patterns)[0].changed
    && A.srAdded(two.patterns.map(x => x.rec ? { ...x, sets: '5' } : x))[0].changed && !A.srAdded([...two.patterns].reverse().map(x => ({ ...x, phase: 'ph_x', direction: [] })))[0].changed);

  const bl = { patterns: [mineRow(row('upper_push', VP, '', { sets: '', reps: '', note: 'nefes' }))], phases: [] };
  const fill = A.srPut(bl, pickOf(res(bl), 'push')), undo = A.srTake(fill, pickOf(res(bl), 'push').rec);
  check('koçun boş satırı yerinde dolar, notu kalır', fill.patterns.length === 1 && fill.patterns[0].exercise === 'Seated Shoulder Press' && fill.patterns[0].note === 'nefes' && fill.patterns[0].load === '12 kg', fill.patterns);
  check('geri alınca boş satır eski hâline döner', JSON.stringify(undo.patterns) === JSON.stringify(bl.patterns), undo.patterns);
  const own = { patterns: [mineRow(row('upper_push', VP, '', { sets: '5', reps: '5' }))], phases: [] };
  const f2 = A.srPut(own, pickOf(res(own), 'push')).patterns[0];
  check('koç dozu yazdıysa bizim kilo karışmaz', f2.sets === '5' && f2.reps === '5' && f2.load === '', f2);

  const PH = (...ids) => ids.map(([id, preset, name]) => ({ id, preset: preset || '', name: name || '' }));
  const at = phases => { const n = A.srPut({ patterns: [], phases }, p); return [n.phases.map(x => x.preset || x.name).join(), n.phases.find(x => x.id === n.patterns[0].phase)]; };
  check('Ana Bölüm açıksa oraya girer', at(PH(['a', 'prep'], ['b', 'main'], ['c', 'cool']))[1].id === 'b');
  check('adı kuvvet olan özel faz bulunur', at(PH(['a', '', 'Isınma'], ['b', '', 'Hız'], ['c', '', 'Kuvvet Bloğu']))[1].id === 'c');
  const op = at(PH(['a', 'prep'], ['c', 'cool']));
  check('yalnız hazırlık ve soğuma varsa Ana Bölüm araya açılır', op[0] === 'prep,main,cool' && op[1].preset === 'main', op);
  check('faz hiç yoksa faz açılmaz', A.srPut(E, p).phases.length === 0 && A.srPut(E, p).patterns[0].phase === '');
  const inPrep = { patterns: [mineRow(row('upper_push', HP, 'Incline Push Up', { phase: 'a' }))], phases: PH(['a', 'prep'], ['b', 'main']) };
  check('hazırlıktaki itiş, kuvvet itişinin eklenmesini engellemez', A.srPut(inPrep, pickOf(res(inPrep), 'push')).patterns.length === 2);

  const ssDays = { [D1]: ses([R('Floor Press', P, HP, 3, { superset: 'B' }), R('One Arm Row', Q, HQ, 3, { superset: 'B' }), R('Goblet Squat', K, 'Squat', 3, { superset: 'A' })]) };
  const ss = run(ath(ssDays));
  check('süperset harfi son programdaki eşleşmeden gelir; eşi olmayan harf alınmaz', slot(ss, 'push').superset.letter === 'B' && slot(ss, 'push').picks[0].row.superset === 'B' && slot(ss, 'push').superset.with.join() === 'pull' && !slot(ss, 'knee').superset, ss.slots.map(x => x.superset));
  const busy = run(ath(ssDays), { patterns: [row('knee_dominant', 'Squat', 'Goblet Squat', { superset: 'B' })] });
  check('harf taslakta başka bir işteyse kullanılmaz', slot(busy, 'push').superset === null && slot(busy, 'push').picks[0].row.superset === '');

  const b = A.diBundle(a, {}, DAY, { libMap: {}, teamDays: {} }); b.tier = { gecerli: 1 };
  const big = ath({ [add(DAY, -9)]: ses([R('Seated Shoulder Press', P, VP, 5, { load: '12 kg' })]), ...hLast });
  const lim = slot(run(big, { bundle: b }), 'push').picks[0];
  check('kademeyi aşan set boş yazılır, tekrar ve kilo kalır', lim.row.sets === '' && lim.row.reps === '8' && lim.row.load === '12 kg', lim.row);
  const hv = slot(run(ath({ [add(DAY, -9)]: ses([R('Hip Thrust', H, 'Hip Thrust', 4, { reps: '3', load: '100 kg' })]) }, prof(['no_heavy_load'])), { patterns: [row('hip_dominant', 'Hip Thrust', '')] }), 'hip').picks[0];
  check('yasağa uymayan ağır doz yazılmaz', ['sets', 'reps', 'load', 'rpe'].every(k => hv.row[k] === ''), hv.row);

  /* Eklendikten sonra gelen ağrı */
  const mark = (w, inst) => { const x = { ...a, ...w }; return A.strengthRecheck({ ath: x, date: DAY, patterns: (inst || one).patterns, cards: LIB, setup: {}, bundle: A.diBundle(x, {}, DAY, { libMap: {}, teamDays: {} }) }); };
  const ok = mark(pain({}))[p.rec], sh = mark(pain({ 'Sol omuz': 2 }))[p.rec], ch = mark(pain({ 'Sol göğüs': 1 }))[p.rec], none = mark({})[p.rec];
  check('anket temizse işaret yok', !ok.why && !ok.survey && A.srMark(ok) === '');
  check('sonradan gelen omuz ağrısı satırı silmez, işaretler', sh.why.code === 'pain' && /^Tekrar bakın: Omuz ağrısı: orta$/.test(A.srMark(sh)), A.srMark(sh));
  check('sonradan gelen göğüs ağrısı satırı işaretler', ch.why.code === 'chest' && /göğüs/.test(A.srMark(ch)));
  check('anket yoksa "anket bekliyor" yazar', none.survey && /anket bekliyor/.test(A.srMark(none)));
  check('onay sorusu: ağrı ve eksik anket sorulur, temizse sorulmaz', /Omuz ağrısı/.test(A.srApproveAsk(one.patterns, { [p.rec]: sh })) && /anketi gelmedi/.test(A.srApproveAsk(one.patterns, { [p.rec]: none })) && A.srApproveAsk(one.patterns, { [p.rec]: ok }) === '');
  const other = { patterns: one.patterns.map(x => ({ ...x, exercise: 'Floor Press' })) };
  check('koç yerine başka hareket yazdıysa satır denetlenmez', !mark({}, other)[p.rec]);
  check('[8] eklenmiş öneri, ağrıyla kapanan paterni öneriye açmaz', (() => { const x = { ...a, ...pain({ 'Sol omuz': 2 }) }; const r = run(x, { patterns: one.patterns }); return !slot(r, 'push').picks.length && slot(r, 'pull').state === 'none'; })());

  /* Kopyalar */
  const clip = A.diTableToClipboard(one);
  check('kopyalanan tablo öneri kimliği taşımaz; aynı tabloya yapıştırınca satır kaybolmaz', !clip.patterns[0].rec && A.diTableFromClipboard(clip, one).patterns.length === 2);
  check('kaydedilen faz öneri kimliği taşımaz', !A.phbRows(one.patterns)[0].rec);
  check('egzersizi silinen satır koçun boş satırıdır, öneri yeniden eklenebilir', (() => { const c = { patterns: A.diMovePatterns([{ ...put, exercise: '' }]), phases: [] }; return !c.patterns[0].rec && !!A.srPut(c, p); })());
  const prog = A.diManualProgram(one, {}, 'Kuvvet');
  check('onaylanan program satırı öneri alanı olmadan taşır', prog.blocks[0].exercises[0].name === 'Seated Shoulder Press' && !JSON.stringify(prog).includes('"rec"'));
}

group('Kararlılık ve dil');
{
  const a = ath(hLast, { rpe: [D1], ...pain({ 'Sol diz önü': 1 }) }), one = JSON.stringify(run(a));
  let same = true, shuffled = true, seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 100; i++) {
    if (JSON.stringify(run(a)) !== one) same = false;
    const mix = LIB.map(c => [rnd(), c]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    if (JSON.stringify(run(a, { cards: mix })) !== one) shuffled = false;
  }
  check('[18] aynı girdi 100 kez → aynı sonuç', same);
  check('[18] kart sırası karıştırılınca aynı sonuç', shuffled);
  const before = JSON.stringify(a); run(a);
  check('motor girdisini değiştirmez', JSON.stringify(a) === before);
  /* Motorun ürettiği her kodun iki dilde de cümlesi olmalı. */
  const src = require('fs').readFileSync(__dirname + '/src/app/605-strength-recommend.jsx', 'utf8');
  const codes = [...new Set([...src.matchAll(/code:(?:[\w.]+\?)?'(\w+)'(?::'(\w+)')?/g)].flatMap(m => [m[1], m[2]]).filter(Boolean))];
  const W = c => ({ code: c, date: DAY, dir: 'h', evidence: 'log', region: 'knee', sev: 2, grade: 2, id: 'no_overhead', eq: 'Barbell', con: { id: 'limited_rom' }, times: 1, n: 1, text: 'x', where: 'x', sets: 3, cap: 3, max: 3, done: 1, draft: 1, later: 1, target: 3, gap: 1, level: 3, tier: 2 });
  const silent = l => { A.setLang(l); return codes.filter(c => !A.srSay(W(c), 'push') || /undefined|NaN|null/.test(A.srSay(W(c), 'push'))); };
  const bad = [...silent('tr'), ...silent('en')]; A.setLang('tr');
  check(`motorun ${codes.length} kodunun hepsinin iki dilde cümlesi var`, codes.length > 35 && !bad.length, bad);
  const p = slot(run(ath(hLast, { rpe: [D1] })), 'push'), q = slot(run(ath(hLast)), 'push');
  check('neden cümlesi kaydı olanla olmayanı ayırır', /yatay yapıldı/.test(A.srSay(p.why, 'push')) && /kayıt yok/.test(A.srSay(q.why, 'push')), [A.srSay(p.why, 'push'), A.srSay(q.why, 'push')]);
}

console.log(`\n${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
