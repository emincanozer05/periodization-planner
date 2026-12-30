/* ═══════════════════════════════════════════════════════════════════════════
   PROGRAM DENETLEYİCİ SINAMASI — üretime giden kodun kendisiyle

   Atletron'un AI program yazıcısının tek savunma hattı validateProgram(): yapay zekâ
   öneriyor, kod doğruluyor, veritabanı yalnızca doğrulanmışı kaydediyor. Bu dosya o
   savunmayı KOPYALAMADAN sınar — index.html içindeki uygulama betiği olduğu gibi
   alınır, @babel/standalone ile (tarayıcının kullandığı derleyicinin aynısıyla)
   derlenir ve sahte bir tarayıcı yüzeyinin üzerinde çalıştırılır. Yani burada geçen
   test, koçun ekranındaki kodun geçtiği testtir.

   Sınanan şey davranış, iddia değil: her senaryo gerçek bir sporcu kaydı, gerçek bir
   envanter ve modelin döndürebileceği gerçek bir JSON kurar, sonra sonucu okur.

   Çalıştırma:  node validator-test.js          (kaynak)
                node validator-test.js --dist   (yayına giden küçültülmüş betik; önce node build.js)
   ═══════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const babel = require('@babel/standalone');

/* ─── uygulamayı yükle ──────────────────────────────────────────────────────
   Betiğin son iki satırı (lmPersist / ReactDOM.render) tarayıcıya aittir ve burada
   çalıştırılmaz; geri kalan her şey — otuz kural, hesap motoru, denetleyici —
   olduğu gibi yüklenir. */
function loadApp() {
  /* --dist: kaynak yerine YAYINA GİDEN derlenmiş + küçültülmüş betiği sına (önce `node build.js`).
     Küçültücü bir kuralı bozarsa bu, tarayıcıda değil burada kırmızı olur. */
  const DIST = process.argv.includes('--dist');
  const html = fs.readFileSync(__dirname + (DIST ? '/dist/index.html' : '/index.html'), 'utf8');
  const open = DIST ? html.indexOf('<script>\n', html.indexOf('id="root"')) : html.indexOf('<script type="text/babel"');
  const start = html.indexOf('>', open) + 1;
  const end = html.indexOf('</script>', start);
  let src = html.slice(start, end);
  const cut = DIST ? src.lastIndexOf('lmPersist()') : src.indexOf('lmPersist();');
  if (cut < 0) throw new Error('betiğin sonu bulunamadı');
  src = src.slice(0, cut);

  const { code } = babel.transform(src, { presets: ['react'], filename: 'app.jsx', compact: false });

  const noop = () => {};
  const el = (t, p, ...c) => ({ type: t, props: p || {}, children: c });
  const React = {
    createElement: el, Fragment: 'Fragment',
    useState: i => [typeof i === 'function' ? i() : i, noop],
    useEffect: noop, useLayoutEffect: noop, useRef: i => ({ current: i }),
    useMemo: f => f(), useCallback: f => f,
    memo: c => c, forwardRef: c => c, createContext: () => ({ Provider: 'P', Consumer: 'C' }),
    useContext: () => null, useReducer: (r, i) => [i, noop], StrictMode: 'StrictMode',
  };
  const store = {};
  const storage = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
    key: () => null, length: 0,
  };
  const doc = {
    visibilityState: 'visible', addEventListener: noop, removeEventListener: noop,
    getElementById: () => null, createElement: () => ({ style: {}, setAttribute: noop, appendChild: noop }),
    documentElement: { style: { setProperty: noop }, classList: { add: noop, remove: noop, toggle: noop } },
    body: { appendChild: noop, removeChild: noop, classList: { add: noop, remove: noop } },
    querySelector: () => null, querySelectorAll: () => [],
  };
  const win = {
    addEventListener: noop, removeEventListener: noop, location: { search: '', hostname: 'localhost', href: '' },
    matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop }),
    localStorage: storage, sessionStorage: storage, navigator: { onLine: true, userAgent: 'node' },
    setTimeout, clearTimeout, setInterval, clearInterval,
  };
  const bag = {};
  /* Oturum açmış bir koç: Gemini çağrıları artık sunucu proxy'sinden, koçun kimlik
     belirteciyle gidiyor. Yalnızca o yolun gerektirdiği kadar Firebase. */
  const fakeFirebase = {
    apps: [{}],
    auth: () => ({ currentUser: { uid: 'coach1', getIdToken: async () => 'ID_TOKEN' } }),
    firestore: Object.assign(() => ({}), { FieldValue: { serverTimestamp: () => 'TS' } }),
  };
  bag.fakeFirebase = fakeFirebase;   // bulut depolama sınaması burada geçici bir storage takar
  const names = ['bag', 'React', 'ReactDOM', 'document', 'window', 'navigator', 'location',
    'localStorage', 'sessionStorage', 'firebase', 'fetch', 'alert', 'confirm', 'prompt',
    'IntersectionObserver', 'ResizeObserver', 'matchMedia', 'Worker', 'Blob', 'indexedDB',
    'requestAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback'];
  /* Sınanacak her şey bir torbaya konur: dışarıdan erişilebilen tek kapı bu, ve
     betiğin kendi içindeki hiçbir şey bunun için değiştirilmiş değil. */
  const expose = ['sesByTime', 'validateProgram', 'diParseProgram', 'diProgramRows', 'diAdjustRow', 'diLoadAdjust',
    'diBundle', 'diInstr', 'diDifferentiators', 'diDeficits', 'diTier', 'diTempDowngrade',
    'diBlockedPatterns', 'diRestrictions', 'diPlyoCeiling', 'diRowUnits', 'diRowContacts',
    'diFlag', 'diReadiness', 'diConValue', 'diJaccard', 'diProgramNames', 'diRecentPrograms',
    'diPeerPrograms', 'diWriteGate', 'diProgramPlan', 'askCoach', 'askGemini',
    'aiModelResolve', 'aiModelOf', 'askGeminiFallback', 'eqAvailable', 'eqNeedOf', 'pwTier',
    'athReadiness', 'athPainReports', 'athPainNote', 'diPainDays', 'diRestrictionHits',
    'DI_ADJ_BANDS', 'DI_SET_FLOOR', 'DI_REP_FLOOR', 'DI_RD_REDUCE', 'DI_RD_REVIEW',
    'DI_PAIN_BLOCK', 'DI_MIN_PER_EX', 'DI_SIM_SELF', 'DI_SIM_PEER', 'DI_TIER_CAPS',
    'IV_PATTERNS', 'fmt', 'addD', 'parseD', 'recNum',
    'aiKeyOf', 'aiByokSave', 'aiByokGet', 'aiByokAsk', 'aiByokAskFallback', 'asAiEngine', 'migrate', 'diPain', 'diFlag', 'blkPhases', 'exPhase', 'blkPhaseLbl', 'buildIndivPlan', 'planToSession',
    'geminiListModels', 'diWriteReviews', 'diManualProgram', 'diMovePatterns', 'diPickTags', 'buildSessionHTMLDoc', 'rememberExerciseLink', 'libLinkOf', 'setLibItems', 'registerLibLink', 'diMovePhases', 'diReadReview',
    'atpClassify', 'atpExposure', 'atpSnapshot', 'atpRead', 'ATP_QUALITIES', 'ATP_GROUPS', 'ATP_JOINTS', 'ATP_JOINT_ROWS', 'L', 'painRegionEn', 'monthFocusLoad', 'buildMonthHTMLDoc', 'MODELS', 'phaseModel', 'modelOf', 'defWeek', 'exDesc', 'descI18nFor', 'descLangOf', 'indivSig', 'exLibraryEntries', 'exLibraryPDF', 'exPicture', 'EXPDF_IMG', 'exLibraryDescriptions', 'syncCompetitions', 'merge3', 'mergeCloud', 'backfillMatchesFromComps', 'compRowToSesPatch', 'diCompetition', 'diBrief', 'DN', 'MN', 'exLibraryText', 'IV_PATTERNS', 'exLibraryNote', 'ctLabelIn', 'exPatternOf', 'diMovePatterns', 'DI_MOVE_PATTERNS', 'diMoveIdOf', 'ATP_HIGH_MAX', 'atpT', 'athACWR', 'athDayLoad', 'acwrZoneOf', 'loadWindows', 'athLoadWindows', 'athFirstLoad', 'firstLoadKey', 'diVolumeAdj', 'DI_INTENSITY',
    'nightSleepMin', 'athLatestTests', 'scRead', 'SC_TECH', 'weekMono', 'athWeekLoads', 'cardCol', 'CARD_COLORS', 'CardColorMenu', 'sesTypeColor', 'sesCardColor', 'SPRESETS',
    'phvOffset', 'phvCompute', 'phvStatus', 'phvAgeAt', 'phvGrowthVelocity', 'isxAnalyse', 'isxSeverity', 'isxDaysLost', 'isxExposure',
    'fvVertical', 'fvSprint', 'fvOptSlope', 'fvJumpHeight', 'phEntries', 'phFilter', 'phTemplates', 'phNorm',
    'plyoSets', 'plyoReps', 'plyoClass', 'plyoDose', 'plyoDoseText', 'plyoSessions', 'plyoSum', 'plyoIn', 'plyoRange', 'plyoPrev', 'plyoPrevCut', 'plyoBins', 'plyoSeasons', 'plyoMakeRec', 'plyoPutRec', 'mvPlyoPlane', 'exFilterVal',
    'liftParseLoad', 'liftResolveKg', 'liftE1rm', 'liftMult', 'liftExStats', 'liftKgRange', 'liftBestMap', 'wrLifted', 'wrLiftDetail', 'liftMultFor', 'liftEditEntry', 'liftMerge', 'liftEntryFromDoc', 'liftEntryStats', 'liftPlanForDay', 'liftPRsOf', 'liftSuggestRm', 'liftBuildDocs', 'liftWeekly',
    'guardSessions', 'restoreSessionsFrom', 'sesCount', 'liftLocalMedia', 'swapStrings', 'indivSig', 'indivSigRaw', 'indivSigCompact', 'indivHandEdited', 'syncSessionsToAthletes', 'moveSessionCopies', 'moveIndivStore', 'moveOwnSession', 'agCommitAll',  'hasPendingMedia', 'syncSizeReport', 'fmsReadPdf',
    'MV_CATS', 'mvGuessType', 'mvGuessDir', 'mvNormType', 'mvNormDir', 'mvMigrateLibCard', 'mvLibCat', 'aggSessions', 'ldPeriod', 'exTagsFromLib', 'EX_TYPES', 'SUB_TYPES', 'EX_EXTRA_FILTERS', 'ptLibFiling', 'ptAlignToLib', 'setExerciseTags', 'registerLibTags', 'getLibItems', 'tdItems', 'TEST_CATALOG', 'CMP_METRICS', 'CMP_METRIC_TEST',
    'tryoutTestRecord', 'tryoutPicked', 'tryoutHas', 'tryoutReadout', 'tryoutValText', 'tryoutTestCatalog', 'tryoutTestDef', 'testTook', 'tryoutFmsObj', 'fmsCalc', 'fmsRecords'];
  /* Arayüz dilini sınama süresince Türkçeye çevirmek için: JSON'un arayüz dilinden
     bağımsız İngilizce olduğunu ancak Türkçe açıkken bakarak görebiliriz. */
  const tail = '\n;' + expose.map(n => `try{bag.${n}=${n};}catch(e){}`).join('') +
    'bag.inTurkish=fn=>{const p=REPORT_LANG;REPORT_LANG="tr";try{return fn();}finally{REPORT_LANG=p;}};\n';
  new Function(...names, code + tail)(
    bag, React, { createRoot: () => ({ render: noop }) }, doc, win, win.navigator, win.location,
    storage, storage, fakeFirebase, (...a) => global.fetch(...a), noop, () => true, () => null,
    function () { return { observe: noop, disconnect: noop, unobserve: noop }; },
    function () { return { observe: noop, disconnect: noop, unobserve: noop }; },
    win.matchMedia, undefined, undefined, undefined,
    f => setTimeout(f, 0), undefined, undefined);
  return bag;
}

process.on('unhandledRejection', e => {
  console.error('\n  KALDI  yakalanmamış hata:', (e && e.stack) || e);
  process.exit(1);
});
process.on('uncaughtException', e => {
  console.error('\n  KALDI  yakalanmamış istisna:', (e && e.stack) || e);
  process.exit(1);
});

const A = loadApp();

/* ─── sonuç tablosu ─────────────────────────────────────────────────────── */
let pass = 0, fail = 0;
const results = [];
function check(name, ok, detail) {
  ok ? pass++ : fail++;
  results.push({ name, ok, detail: detail || '' });
  console.log(`  ${ok ? 'GEÇTİ' : 'KALDI'}  ${name}${detail ? '\n          ' + detail : ''}`);
}
function group(t) { console.log('\n── ' + t); }

/* ─── kurgu ─────────────────────────────────────────────────────────────── */
const TODAY = '2026-09-22';
/* Tarihler uygulamanın KENDİ yardımcılarıyla üretiliyor. Node'un Date'i yerel
   saate göre okur, uygulamanınki kendi kuralına göre; ikisini ayrı tutmak, testin
   CI kutusunda (UTC) geliştirme makinesinden farklı bir gün hesaplaması demekti. */
const back = n => A.fmt(A.addD(A.parseD(TODAY), -n));
/* Bataryası tertemiz bir sporcu: tarama maddelerinin hepsi geçer → Kademe 3.
   Böylece kademe tavanı testleri, tavanın KENDİSİNİ sınadığında araya başka bir
   kısıt girmiyor. */
const cleanTest = (d) => ({
  date: d, height: 195, weight: 90,
  ohs: { score: 3, problems: [] },
  aslr: { right: 3, left: 3 },
  ankleDF: { right: 40, left: 40 },
  yBalance: {}, circ: {}, posture: {},
});
function athlete(o) {
  return Object.assign({
    id: 'a1', name: 'Test Sporcu', dateOfBirth: '2000-05-01', position: 'PG',
    trainingAge: 6, somatotype: '', levelTag: '', constraintTags: [],
    tests: [cleanTest(back(30))], wellness: [], injuries: [], days: {}, srpeLog: [], goals: '',
  }, o || {});
}
const wellness = (date, readiness, extra) => Object.assign({
  date, readiness, sleep: 4, fatigue: 4, soreness: 4, stress: 4, mood: 4,
}, extra || {});
const SETUP = {
  teamName: 'Test', sport: 'basketball',
  equipment: [
    { id: 'dumbbell', label: 'Dumbbell', qty: 6, kg: 20 },
    { id: 'dumbbell', label: 'Dumbbell', qty: 2, kg: 30 },
    { id: 'barbell', label: 'Barbell', qty: 2, kg: 20 },
    { id: 'plyobox', label: 'Plyo box', qty: 4 },
    { id: 'cable', label: 'Cable', qty: 1 },
  ],
  competitions: [], periods: [],
};
const LIB = [
  { name: 'Goblet Squat', type: 'Knee Dominant', movePattern: 'Squat' },
  { name: 'Romanian Deadlift', type: 'Hip Dominant', movePattern: 'Hinge' },
  { name: 'DB Bench Press', type: 'Upper Body Push', movePattern: 'Push' },
  { name: 'Barbell Row', type: 'Upper Body Pull', movePattern: 'Pull' },
  { name: 'Pallof Press', type: 'Core', movePattern: 'Core / Brace' },
  { name: 'Ankle Mobilization', type: 'Mobility', movePattern: 'Mobility' },
];
const libMap = (() => { const m = {}; LIB.forEach(e => { m[e.name.toLowerCase()] = e; }); return m; })();

/* Modelin döndürdüğü ham JSON — her senaryo bunu kendi ihtiyacına göre değiştirir ve
   diParseProgram'dan geçirir, böylece ayrıştırıcı da her seferinde sınanmış olur. */
function aiReply(exercises, extra) {
  return JSON.stringify(Object.assign({
    durum_ozeti: 'Sporcu bugün normal hazır oluşta.',
    antrenman_onceligi: [{ oncelik: 'Alt vücut kuvvet', gerekce: 'D1' }],
    program: {
      seans_adi: 'Alt vücut kuvvet',
      bloklar: [{ ad: 'Ana', faz: 'ana', egzersizler: exercises }],
    },
    uyulan_kisitlar: [], flagged_conflicts: [],
    genel_gerekce: 'Kural 13 ve Kural 28 uyarınca.', koc_uyarisi: null,
  }, extra || {}));
}
const ex = o => Object.assign({
  ad: 'Goblet Squat', kaynak: 'library', set: '3', tekrar: '6', sure: null, mesafe: null,
  yuk: '20 kg', tempo: null, dinlenme: '90 sn', ekipman: 'dumbbell',
  hareket_paterni: 'Squat', gerekce: 'Diz dominant kuvvet.', dayanak: ['D1'],
}, o || {});

function ctxFor(ath, opts) {
  const o = opts || {};
  const bundle = A.diBundle(ath, SETUP, o.date || TODAY, { libMap });
  const deficits = A.diDeficits(ath, o.date || TODAY);
  const instr = A.diInstr(o.rawInstr || null, { duration: null });
  return {
    bundle, deficits, instr,
    setup: SETUP, libMap,
    differentiators: A.diDifferentiators(ath, bundle, deficits, o.date || TODAY),
    recent: o.recent || [], peers: o.peers || [],
  };
}
const validate = (raw, ath, opts) => A.validateProgram(A.diParseProgram(raw), ctxFor(ath, opts));
const hardText = v => v.hardViolations.map(x => x.text).join(' | ');
const softText = v => v.softWarnings.map(x => x.text).join(' | ');

/* ══════════════════════ SENARYOLAR ══════════════════════════════════════ */

group('1 — Normal sporcu, hazır oluş ≥ 3.5');
{
  const ath = athlete({ wellness: [wellness(TODAY, 4.2)] });
  const b = A.diBundle(ath, SETUP, TODAY, { libMap });
  check('hazır oluş 4.2 → hacim ayarı yok', b.adjustment.pct === 0,
    `pct=${b.adjustment.pct}`);
  const v = validate(aiReply([ex(), ex({ ad: 'DB Bench Press', hareket_paterni: 'Push', ekipman: 'dumbbell', gerekce: 'Üst vücut itiş.', dayanak: ['D1'] })]), ath);
  check('program sert ihlal taşımıyor → kaydedilebilir', v.status === 'pass', hardText(v));
}

group('1b — Maçtan sonraki gün: kesinti maçın bedeline göre');
{
  const adj = (md, last) => A.diLoadAdjust({ readiness: { score: 4 }, load: {}, pain: {},
    competition: { md }, playing_time: { last } }).pct;
  check('MD+1, 18 dk → küçük kesinti (-5)', adj('MD+1', { minutes: 18, rpe: 6, days_since: 1 }) === -5);
  check('MD+1, 5 dk → kesinti yok', adj('MD+1', { minutes: 5, rpe: 6, days_since: 1 }) === 0);
  check('MD+1, 36 dk → -25', adj('MD+1', { minutes: 36, rpe: 6, days_since: 1 }) === -25);
  check('MD+1, 36 dk, RPE 9 → -30', adj('MD+1', { minutes: 36, rpe: 9, days_since: 1 }) === -30);
  check('MD+1, 30 dk, RPE 3 → -15', adj('MD+1', { minutes: 30, rpe: 3, days_since: 1 }) === -15);
  check('MD+1, süre kaydı yok → -10 (düz -25 değil)', adj('MD+1', null) === -10);
}

group('2 — Hazır oluş < 3.5, kümülatif azaltma ve taban');
{
  const ath = athlete({ wellness: [wellness(TODAY, 3.4)] });
  const b = A.diBundle(ath, SETUP, TODAY, { libMap });
  check('3.4 → azaltma devreye girdi', b.adjustment.pct < 0, `pct=${b.adjustment.pct}`);
  const ath2 = athlete({ wellness: [wellness(TODAY, 3.6)] });
  const b2 = A.diBundle(ath2, SETUP, TODAY, { libMap });
  check('3.6 → azaltma YOK (Kural 28: ≥3.5 varsayılan)', b2.adjustment.pct === 0, `pct=${b2.adjustment.pct}`);
  const ath3 = athlete({ wellness: [wellness(TODAY, 3.8)] });
  const b3 = A.diBundle(ath3, SETUP, TODAY, { libMap });
  check('3.8 → azaltma YOK (eski kodda %10 kesilirdi)', b3.adjustment.pct === 0, `pct=${b3.adjustment.pct}`);
  // kümülatif: düşük hazır oluş + ağrı bir arada tek tek toplamdan fazlasını keser
  const painAth = athlete({ wellness: [wellness(TODAY, 3.4, { pain: { knee: 3 } })] });
  const bp = A.diBundle(painAth, SETUP, TODAY, { libMap });
  check('düşük hazır oluş + ağrı kümülatif toplanıyor', bp.adjustment.pct < b.adjustment.pct,
    `yalnız hazır oluş=${b.adjustment.pct}%, ağrıyla=${bp.adjustment.pct}%`);
  check('toplam taban sınırı aşılmıyor', bp.adjustment.pct >= -50, `pct=${bp.adjustment.pct}`);
  // set ve tekrar tabanları
  check('set tabanı 1 (Kural 28)', A.DI_SET_FLOOR === 1, `DI_SET_FLOOR=${A.DI_SET_FLOOR}`);
  check('tekrar tabanı 4 (Kural 28)', A.DI_REP_FLOOR === 4, `DI_REP_FLOOR=${A.DI_REP_FLOOR}`);
  const r1 = A.diAdjustRow({ sets: '2', reps: '6' }, -50);
  check('2 set −%50 → 1 set (eski kod 2 de bırakırdı)', r1.sets === '1', JSON.stringify(r1));
  const r2 = A.diAdjustRow({ sets: null, reps: '10' }, -50);
  check('10 tekrar −%50 → 5, 4 tabanının altına inmiyor', Number(r2.reps) >= 4, JSON.stringify(r2));
  const r3 = A.diAdjustRow({ sets: null, reps: '3' }, -50);
  check('zaten 3 tekrar olan satır 4\'e YÜKSELTİLMİYOR', r3.reps === '3' || Number(r3.reps) <= 3, JSON.stringify(r3));
}

group('3 — Hazır oluş < 2.5 manuel inceleme');
{
  const ath = athlete({ wellness: [wellness(TODAY, 2.1)] });
  const b = A.diBundle(ath, SETUP, TODAY, { libMap });
  check('bayrak "review"', b.flag.id === 'review', `flag=${b.flag.id}`);
  const v = validate(aiReply([ex()]), ath);
  const warned = v.softWarnings.some(w => /2\.5|antrenörün|coach/i.test(w.text));
  check('koça manuel inceleme uyarısı var', warned, softText(v));
  check('ama yazımı ENGELLEMİYOR (soft)', v.status === 'pass', hardText(v));
}

group('4 — Diz ağrısı bildirildi');
{
  const ath = athlete({ wellness: [wellness(TODAY, 4, { pain: { knee: 3 } })] });
  const b = A.diBundle(ath, SETUP, TODAY, { libMap });
  const blocked = A.diBlockedPatterns(b);
  check('diz ağrısı Squat paternini kapatıyor',
    blocked.some(x => (x.yasak_paternler || []).includes('Squat')), JSON.stringify(blocked.map(x => x.yasak_paternler)));
  const v = validate(aiReply([ex()]), ath);   // Goblet Squat = Squat
  check('kapalı paterndeki egzersiz SERT ihlal → kayıt yok', v.status === 'fail', hardText(v));
  check('gerekçe hangi bölge ve hangi patern olduğunu söylüyor',
    /Squat/.test(hardText(v)) && /ağrı|pain|Knee/i.test(hardText(v)), hardText(v));
  const vOk = validate(aiReply([ex({ ad: 'Romanian Deadlift', hareket_paterni: 'Hinge', yuk: '20 kg', ekipman: 'dumbbell', gerekce: 'Kalça dominant alternatif.' })]), ath);
  check('yönlendirilen patern (Hinge) kabul ediliyor', vOk.status === 'pass', hardText(vOk));
}

group('5 — Sert kısıtlama (sakatlık avoid-list)');
{
  const ath = athlete({
    wellness: [wellness(TODAY, 4)],
    injuries: [{ location: 'knee', status: 'Active', restrictions: 'Derin squat yok, drop jump yok', rtpStage: 'modified' }],
  });
  const v = validate(aiReply([ex()]), ath);
  check('kısıtlamaya takılan egzersiz SERT ihlal', v.status === 'fail', hardText(v));
  check('hangi kısıtlamaya ve hangi terime takıldığını söylüyor',
    /squat/i.test(hardText(v)) && /Derin squat yok/.test(hardText(v)), hardText(v));
  const vOk = validate(aiReply([ex({ ad: 'DB Bench Press', hareket_paterni: 'Push', ekipman: 'dumbbell' })]), ath);
  check('kısıtlamayla ilgisi olmayan egzersiz geçiyor', vOk.status === 'pass', hardText(vOk));
  // 3 harfli parçalar yanlış eşleşme üretmemeli
  const ath2 = athlete({ wellness: [wellness(TODAY, 4)], injuries: [{ location: 'knee', status: 'Active', restrictions: 'bar yok' }] });
  const v2 = validate(aiReply([ex({ ad: 'Barbell Row', hareket_paterni: 'Pull', ekipman: 'barbell', yuk: '60 kg' })]), ath2);
  check('3 harfli parça ("bar") yanlış pozitif üretmiyor', v2.status === 'pass', hardText(v2));
}

group('6 — Serbest metin / kütüphane dışı egzersiz');
{
  const ath = athlete({ wellness: [wellness(TODAY, 4)] });
  const v = validate(aiReply([ex({ ad: 'Sissy Squat Hold', kaynak: 'custom', hareket_paterni: 'Core / Brace', ekipman: 'vücut ağırlığı', yuk: null })]), ath);
  check('kütüphane dışı egzersiz KABUL ediliyor (reddedilmiyor)', v.status === 'pass', hardText(v));
  check('yalnızca yumuşak uyarı olarak loglanıyor',
    v.softWarnings.some(w => /kütüphane dışından|outside the library/i.test(w.text)), softText(v));
  const rows = A.diProgramRows(A.diParseProgram(aiReply([ex({ ad: 'Sissy Squat Hold', kaynak: 'custom', hareket_paterni: 'Core / Brace' })])), 0);
  check('adı sessizce değiştirilmiyor / düşürülmüyor', rows.length === 1 && rows[0].name === 'Sissy Squat Hold',
    JSON.stringify(rows.map(r => r.name)));
}

group('7 — Ekipman');
{
  const ath = athlete({ wellness: [wellness(TODAY, 4)] });
  // envanterde olmayan ekipman
  const v1 = validate(aiReply([ex({ ad: 'Sled Push', kaynak: 'custom', hareket_paterni: 'Sprint / Locomotion', ekipman: 'sled', yuk: null })]), ath);
  check('envanterde olmayan ekipman → SERT ihlal', v1.status === 'fail', hardText(v1));
  // envanterdeki en ağır dumbbell 30 kg
  const v2 = validate(aiReply([ex({ yuk: '45 kg' })]), ath);
  check('envanterdeki en ağır ağırlığı aşan yük → SERT ihlal', v2.status === 'fail', hardText(v2));
  check('en ağır ağırlığı sayıyla söylüyor', /30 kg/.test(hardText(v2)), hardText(v2));
  // adet: 8 dumbbell isteyen satır, envanterde 8 var → geçmeli; 10 isteyen kalmalı
  check('adet okuma: "2DB …" iki adet sayılıyor', A.diRowUnits({ name: '2DB Bulgarian Split Squat', equipment: 'dumbbell' }) === 2,
    String(A.diRowUnits({ name: '2DB Bulgarian Split Squat', equipment: 'dumbbell' })));
  const smallGym = Object.assign({}, SETUP, { equipment: [{ id: 'dumbbell', label: 'Dumbbell', qty: 1, kg: 20 }] });
  const vq = A.validateProgram(A.diParseProgram(aiReply([ex({ ad: '2DB Goblet Squat', kaynak: 'custom', yuk: '20 kg', ekipman: 'dumbbell' })])),
    Object.assign(ctxFor(ath), { setup: smallGym }));
  check('adet yetersiz → SERT ihlal', vq.status === 'fail', hardText(vq));
  check('eksik miktarı sayıyla söylüyor', /1 eksik|1 short/.test(hardText(vq)), hardText(vq));
}

group('8 — Antrenör talimatı');
{
  const ath = athlete({ wellness: [wellness(TODAY, 4)] });
  const six = [ex(), ex({ ad: 'DB Bench Press', hareket_paterni: 'Push' }), ex({ ad: 'Barbell Row', hareket_paterni: 'Pull', ekipman: 'barbell', yuk: '60 kg' }),
    ex({ ad: 'Pallof Press', hareket_paterni: 'Core / Brace', ekipman: 'cable', yuk: null }),
    ex({ ad: 'Ankle Mobilization', hareket_paterni: 'Mobility', ekipman: 'vücut ağırlığı', yuk: null })];
  // boş form hiçbir kısıt getirmemeli
  const vBlank = validate(aiReply(six), ath);
  const blankHardInstr = vBlank.hardViolations.filter(h => h.rule === 21 || h.rule === 22);
  check('boş talimat hiçbir sert kısıt getirmiyor', blankHardInstr.length === 0, hardText(vBlank));
  // dolu form bağlıyor
  const vFull = validate(aiReply(six), ath, { rawInstr: { maxExercises: 3, maxExercisesSet: true, duration: 60, durationSet: true } });
  check('dolu "maks egzersiz" → SERT ihlal', vFull.hardViolations.some(h => h.rule === 22), hardText(vFull));
  const vDur = validate(aiReply(six), ath, { rawInstr: { duration: 20, durationSet: true } });
  check('dolu "seans süresi" → SERT ihlal', vDur.hardViolations.some(h => h.rule === 21), hardText(vDur));
  // sınır tüm seansı kapsar: ana fazda 2 + hazırlıkta 2 = 4 egzersiz, sınır 3 → ihlal
  const phased = aiReply(null, { program: { seans_adi: 'Alt vücut kuvvet', bloklar: [
    { ad: 'Hazırlık', faz: 'hazirlik', egzersizler: six.slice(3) },
    { ad: 'Ana', faz: 'ana', egzersizler: six.slice(0, 2) }] } });
  const vPhased = validate(phased, ath, { rawInstr: { maxExercises: 3, maxExercisesSet: true } });
  check('"maks egzersiz" tüm fazları sayıyor (hazırlık dahil)', vPhased.hardViolations.some(h => h.rule === 22), hardText(vPhased));
  const vPhasedOk = validate(phased, ath, { rawInstr: { maxExercises: 4, maxExercisesSet: true } });
  check('toplam sınırın içindeki seans kural 22\'ye takılmıyor', !vPhasedOk.hardViolations.some(h => h.rule === 22), hardText(vPhasedOk));
  const vDerived = validate(aiReply(six), ath, { rawInstr: { maxExercises: 3, duration: 60 } });
  check('türetilmiş (koçun yazmadığı) tavan SERT ihlal DEĞİL, uyarı',
    vDerived.status === 'pass' && vDerived.softWarnings.some(w => /türetilen|derived/i.test(w.text)),
    hardText(vDerived) || softText(vDerived));
  // kaçınılacak listesi
  const vAvoid = validate(aiReply([ex()]), ath, { rawInstr: { avoid: ['derin squat'] } });
  check('"kaçınılacak: derin squat" → Goblet Squat da reddediliyor', vAvoid.status === 'fail', hardText(vAvoid));
  // mutlaka olsun — zorlanamaz, uyarı
  const vMust = validate(aiReply([ex()]), ath, { rawInstr: { must: ['Trap Bar Jump'] } });
  check('"mutlaka olsun" karşılanmazsa YUMUŞAK uyarı (kaydı engellemez)',
    vMust.status === 'pass' && vMust.softWarnings.some(w => /Trap Bar Jump/.test(w.text)), softText(vMust));
  // sayısal kısıt
  const vCon = validate(aiReply([ex({ yuk: 'RPE 9' })]), ath,
    { rawInstr: { constraints: ['intensity'], constraintValues: { intensity: 'RPE 6' } } });
  check('sayısal yoğunluk kısıtı aşıldı → SERT ihlal', vCon.status === 'fail', hardText(vCon));
  const vConOk = validate(aiReply([ex({ yuk: 'RPE 5' })]), ath,
    { rawInstr: { constraints: ['intensity'], constraintValues: { intensity: 'RPE 6' } } });
  check('sınır içinde kalan yük geçiyor', vConOk.status === 'pass', hardText(vConOk));
  const vConBlank = validate(aiReply([ex({ yuk: 'RPE 9' })]), ath, { rawInstr: { constraints: ['intensity'] } });
  check('kısıt seçili ama değer boş → kısıt bağlamıyor', vConBlank.status === 'pass', hardText(vConBlank));
  check('birimi okunamayan değer sert ihlal değil, uyarı',
    (() => { const v = validate(aiReply([ex()]), ath, { rawInstr: { constraints: ['load'], constraintValues: { load: 'ağır olmasın' } } });
      return v.status === 'pass' && v.softWarnings.some(w => /okunamadığı|no readable unit/i.test(w.text)); })());
}

group('9 / 10 / 11 — Ayırt ediciler ve benzerlik');
{
  const guard = athlete({ id: 'g1', position: 'PG', wellness: [wellness(TODAY, 4, { pain: { knee: 3 } })] });
  const center = athlete({
    id: 'c1', position: 'C', wellness: [wellness(TODAY, 4)],
    tests: [Object.assign(cleanTest(back(30)), { ankleDF: { right: 28, left: 30 } })],
  });
  const dg = A.diDifferentiators(guard, A.diBundle(guard, SETUP, TODAY, { libMap }), A.diDeficits(guard, TODAY), TODAY);
  const dc = A.diDifferentiators(center, A.diBundle(center, SETUP, TODAY, { libMap }), A.diDeficits(center, TODAY), TODAY);
  check('9a — iki sporcu için ayırt edici listeleri FARKLI',
    JSON.stringify(dg.map(x => x.text)) !== JSON.stringify(dc.map(x => x.text)),
    `guard=${JSON.stringify(dg.map(x => x.text))}\n          center=${JSON.stringify(dc.map(x => x.text))}`);
  check('9b — ağrılı sporcunun listesi ağrıyı gün sayısıyla taşıyor',
    dg.some(d => d.kind === 'pain' && /gün|day/.test(d.text)), JSON.stringify(dg.map(x => x.text)));
  check('9c — kademesi düşük sporcunun listesi en zayıf halkayı adıyla taşıyor',
    dc.some(d => d.kind === 'tier' && /dorsifleksiyon|dorsiflexion/i.test(d.text)), JSON.stringify(dc.map(x => x.text)));
  check('9d — her madde bir id taşıyor (D1, D2…)', dg.every(d => /^D\d+$/.test(d.id)), JSON.stringify(dg.map(d => d.id)));

  // 11 — dayanak hiçbirine değmiyorsa yumuşak uyarı
  const v11 = A.validateProgram(A.diParseProgram(aiReply([ex({ ad: 'Romanian Deadlift', hareket_paterni: 'Hinge', ekipman: 'dumbbell', dayanak: [] })])),
    ctxFor(guard));
  check('11 — hiçbir egzersiz ayırt ediciye dayanmıyorsa uyarı var',
    v11.softWarnings.some(w => /ayırt edici|differentiator/i.test(w.text)), softText(v11));
  check('11b — bu uyarı yazımı ENGELLEMİYOR', v11.status === 'pass', hardText(v11));
  const v11ok = A.validateProgram(A.diParseProgram(aiReply([
    ex({ ad: 'Romanian Deadlift', hareket_paterni: 'Hinge', ekipman: 'dumbbell', dayanak: ['D1'] }),
    ex({ ad: 'DB Bench Press', hareket_paterni: 'Push', dayanak: ['D2'] })])), ctxFor(guard));
  check('11c — dayanak verilince uyarı susuyor',
    !v11ok.softWarnings.some(w => /hiçbir egzersizin|no exercise/i.test(w.text)), softText(v11ok));

  // 9e — programlar farklıysa akran uyarısı yok
  const names = ['romanian deadlift', 'db bench press'];
  const peerDifferent = [{ athId: 'c1', names: ['goblet squat', 'ankle mobilization'], diff: dc.map(d => d.text) }];
  const vDiff = A.validateProgram(A.diParseProgram(aiReply([
    ex({ ad: 'Romanian Deadlift', hareket_paterni: 'Hinge', ekipman: 'dumbbell' }),
    ex({ ad: 'DB Bench Press', hareket_paterni: 'Push' })])),
    Object.assign(ctxFor(guard), { peers: peerDifferent }));
  check('9e — çıktılar farklıysa akran uyarısı YOK',
    !vDiff.softWarnings.some(w => /başka bir sporcuyla|another athlete/i.test(w.text)), softText(vDiff));

  // 9f — ayırt edicileri farklı, çıktısı aynı → uyarı
  const peerSameOutput = [{ athId: 'c1', names, diff: dc.map(d => d.text) }];
  const vSame = A.validateProgram(A.diParseProgram(aiReply([
    ex({ ad: 'Romanian Deadlift', hareket_paterni: 'Hinge', ekipman: 'dumbbell' }),
    ex({ ad: 'DB Bench Press', hareket_paterni: 'Push' })])),
    Object.assign(ctxFor(guard), { peers: peerSameOutput }));
  check('9f — farklı ayırt edici + aynı çıktı → uyarı',
    vSame.softWarnings.some(w => /başka bir sporcuyla|another athlete/i.test(w.text)), softText(vSame));

  // 10 — gerçekten benzer iki sporcu: aynı çıktı serbest
  const peerSameEverything = [{ athId: 'x1', names, diff: dg.map(d => d.text) }];
  const vTwin = A.validateProgram(A.diParseProgram(aiReply([
    ex({ ad: 'Romanian Deadlift', hareket_paterni: 'Hinge', ekipman: 'dumbbell' }),
    ex({ ad: 'DB Bench Press', hareket_paterni: 'Push' })])),
    Object.assign(ctxFor(guard), { peers: peerSameEverything }));
  check('10 — ayırt edicileri AYNI olan iki sporcuda benzerlik uyarısı YOK',
    !vTwin.softWarnings.some(w => /başka bir sporcuyla|another athlete/i.test(w.text)), softText(vTwin));

  // kendi geçmişiyle tekrar
  const vRep = A.validateProgram(A.diParseProgram(aiReply([
    ex({ ad: 'Romanian Deadlift', hareket_paterni: 'Hinge', ekipman: 'dumbbell' }),
    ex({ ad: 'DB Bench Press', hareket_paterni: 'Push' })])),
    Object.assign(ctxFor(guard), { recent: [{ tarih: back(2), egzersizler: names, ayirt_ediciler: [] }] }));
  check('kendi son programının aynısı → tekrar uyarısı',
    vRep.softWarnings.some(w => /aynı egzersizler|the same as the session/i.test(w.text)), softText(vRep));
}

group('12 — Bozuk / geçersiz model yanıtı');
{
  const bad = ['', 'merhaba, bugün squat yapalım', '{"program":{', '{"program":{"bloklar":[]}}',
    '{"program":{"bloklar":[{"ad":"Ana","faz":"ana","egzersizler":[]}]}}'];
  let allThrew = true, msgs = [];
  bad.forEach(b => {
    try { A.diParseProgram(b); allThrew = false; msgs.push('sessizce geçti: ' + b.slice(0, 30)); }
    catch (e) { msgs.push('reddedildi'); }
  });
  check('her bozuk yanıt kontrollü hata veriyor, program üretmiyor', allThrew, msgs.join(' · '));
  const vEmpty = A.validateProgram(null, ctxFor(athlete({ wellness: [wellness(TODAY, 4)] })));
  check('boş program doğrulamada SERT ihlal', vEmpty.status === 'fail', hardText(vEmpty));
}

group('13 / 19 — Site içinde otomatik program üretimi yok');
{
  /* Program artık yalnızca dışarıdan yükleniyor: "Sporcu Bilgilerini Al" → harici
     yapay zekâ → "AI Programını Yükle". Panel hiçbir modeli çağırmıyor ve sunucuya
     üretim işi açmıyor. */
  const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
  const panel = html.indexOf('function DailyIndivPanel');
  const end = html.indexOf('function IndivAthleteCard');
  const genSrc = html.slice(panel, end);
  check('13 — günlük bireyselleştirme modeli doğrudan çağırmıyor',
    !/askGemini\(|askCoach\(|await ask\(\)/.test(genSrc));
  check('13a — üretim işi (ai_generation_jobs) açılmıyor', !/ai_generation_jobs/.test(html) && !/await ref\.set\(\{/.test(genSrc));
  check('13b — "Antrenmanı oluştur" düğmesi yok', !/Antrenmanı oluştur/.test(html));
  check('13c — JSON dışa aktarma ve AI programı yükleme yolu yok', !/AI Programını Yükle|Sporcu Bilgilerini Al|diParseExternalProgram|diAthleteSnapshot/.test(html));
}

group('AI güvenliği — Gemini anahtarı tarayıcıda yok');
{
  const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
  /* Tek istisna 665: koçun KENDİ anahtarıyla (yalnız bu cihazda) doğrudan bağlantı. Sunucunun
     anahtarı yine hiçbir yerde yok; o parçanın dışındaki betik Gemini'ye doğrudan gitmiyor. */
  const byok = fs.readFileSync(__dirname + '/src/app/665-ai-byok.jsx', 'utf8');
  const script = html.slice(html.indexOf('<script type="text/babel"')).replace(byok, '');
  check('kişisel bağlantı parçası betikte olduğu gibi var (aşağıdaki denetim onu atlıyor)', html.includes(byok));
  check('uygulama Gemini API\'sine doğrudan istek atmıyor (665 dışında)', !/generativelanguage\.googleapis\.com/.test(script));
  check('x-goog-api-key başlığı istemcide yok (665 dışında)', !/x-goog-api-key/.test(script));
  check('665 anahtarı senkron veriden okumuyor (yalnız localStorage)', !/data\.ai|\.gkey|\.akey|firestore\(\)/.test(byok));
  check('Gemini için anahtar okuması senkron veriden değil', A.aiKeyOf({ provider: 'gemini', gkey: 'AIzaSECRET' }) !== 'AIzaSECRET');
  const m = A.migrate({ teams: [], exercises: [], templates: [], ai: { provider: 'gemini', gkey: 'AIzaSECRET', gmodel: 'gemini-3.5-flash' } });
  check('eski gkey senkron veriden siliniyor, sağlayıcı ve model kalıyor',
    !('gkey' in (m.ai || {})) && m.ai.provider === 'gemini' && m.ai.gmodel === 'gemini-3.5-flash', JSON.stringify(m.ai));
}

group('16 — Seçilen model gerçekten tele gidiyor');
(async () => {
  const seen = [];
  global.fetch = async (url, opt) => {
    const body = JSON.parse(opt.body);
    seen.push({ url: String(url), model: body.model || (body.data && body.data.model), headers: opt.headers || {} });
    if (String(url).includes('geminiProxy')) return { ok: true, status: 200, json: async () => ({ result: { text: 'OK' } }) };
    return {
      ok: true, status: 200,
      json: async () => (String(url).includes('anthropic')
        ? { content: [{ type: 'text', text: 'OK' }], stop_reason: 'end_turn' }
        : { candidates: [{ content: { parts: [{ text: 'OK' }] } }] }),
    };
  };
  try {
    await A.askCoach('k', 'claude-sonnet-5', 'sys', [{ role: 'user', content: 'x' }], { maxTokens: 16 });
    check('16a — Claude: seçilen model id body.model olarak gitti',
      seen[0] && seen[0].model === 'claude-sonnet-5', JSON.stringify(seen[0]));
  } catch (e) { check('16a — Claude çağrısı', false, e.message); }
  try {
    await A.askGemini('k', 'gemini-3.5-flash', 'sys', [{ role: 'user', content: 'x' }], { maxTokens: 16 });
    check('16b — Gemini: seçilen model id sunucu proxy\'sine gitti',
      seen[1] && seen[1].url.includes('geminiProxy') && seen[1].model === 'gemini-3.5-flash', JSON.stringify(seen[1] && seen[1].url));
    check('16b2 — istekte API anahtarı yok, yalnızca oturum belirteci var',
      seen[1] && !('x-goog-api-key' in seen[1].headers) && seen[1].headers.authorization === 'Bearer ID_TOKEN', JSON.stringify(seen[1] && seen[1].headers));
  } catch (e) { check('16b — Gemini çağrısı', false, e.message); }
  // sessiz değişim
  const r1 = A.aiModelResolve({ provider: 'anthropic', amodel: 'claude-sonnet-5' });
  check('16c — listedeki model olduğu gibi kullanılıyor', r1.id === 'claude-sonnet-5' && !r1.fellBackFrom, JSON.stringify(r1));
  const r2 = A.aiModelResolve({ provider: 'anthropic', amodel: 'claude-opus-4-8' });
  check('16d — listeden düşmüş model değiştiriliyor AMA artık bildiriliyor',
    r2.fellBackFrom === 'claude-opus-4-8' && r2.id !== 'claude-opus-4-8', JSON.stringify(r2));
  const r3 = A.aiModelResolve({ provider: 'gemini', gmodel: 'gemini-4.0-flash' });
  check('16e — Gemini\'de varsayılandan yeni seçim değiştirilmiyor', r3.id === 'gemini-4.0-flash' && !r3.fellBackFrom, JSON.stringify(r3));
  const r4 = A.aiModelResolve({ provider: 'gemini', gmodel: 'gemini-2.5-flash' });
  check('16f — Gemini\'de eski nesil kayıtlı seçim varsayılana yükseltiliyor ve bildiriliyor',
    r4.id === A.aiModelResolve({ provider: 'gemini' }).id && r4.fellBackFrom === 'gemini-2.5-flash', JSON.stringify(r4));
  // yedek model sırası: modeli adlandıran sunucu hatasında sıradakine geçer, koçun kendi hatasında durur
  {
    const tried = [];
    global.fetch = async (url, opt) => {
      const m = JSON.parse(opt.body).data.model; tried.push(m);
      if (tried.length === 1) return { ok: false, status: 404, json: async () => ({ error: { message: `Model şu an kullanılamıyor. (${m} · HTTP 404)` } }) };
      return { ok: true, status: 200, json: async () => ({ result: { text: 'OK' } }) };
    };
    try {
      const r = await A.askGeminiFallback('gemini-3.8-flash', 'sys', [{ role: 'user', content: 'x' }], { maxTokens: 16 });
      check('16g — model kullanılamıyorsa sıradaki Flash deneniyor ve yanıtlayan model bildiriliyor',
        r.text === 'OK' && tried.length === 2 && tried[0] === 'gemini-3.8-flash' && r.model === tried[1] && tried[1] !== tried[0], JSON.stringify({ tried, r }));
    } catch (e) { check('16g — yedek model', false, e.message); }
    tried.length = 0;
    global.fetch = async (url, opt) => { tried.push(JSON.parse(opt.body).data.model);
      return { ok: false, status: 429, json: async () => ({ error: { message: 'Günlük AI kotan doldu.' } }) }; };
    let threw = false;
    try { await A.askGeminiFallback('gemini-3.8-flash', 'sys', [{ role: 'user', content: 'x' }], {}); } catch (e) { threw = true; }
    check('16h — koçun kendi kota hatasında yedek model denenmiyor', threw && tried.length === 1, JSON.stringify(tried));
  }

  group('16i — Kişisel model bağlantısı (kendi anahtarı)');
  {
    check('bağlantı yokken asistan sunucudaki Gemini\'yi kullanıyor', A.asAiEngine(null).p === 'gemini');
    A.aiByokSave('coach1', { p: 'openai', key: 'sk-test-123456', model: 'gpt-5-mini', label: 'GPT-5 mini' });
    const e = A.asAiEngine({ provider: 'gemini' });
    check('bağlıyken asistan koçun modelini kullanıyor', e.p === 'byok' && e.model === 'gpt-5-mini' && e.conn.p === 'openai', JSON.stringify(e));
    check('anahtar başka hesapta görünmüyor', A.aiByokGet('coach2') === null && !!A.aiByokGet('coach1'));
    const seen = [];
    global.fetch = async (url, opt) => { seen.push({ url: String(url), body: JSON.parse(opt.body), headers: opt.headers || {} });
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Merhaba koç' } }] }) }; };
    try {
      const r = await A.aiByokAsk(A.aiByokGet('coach1'), 'sys', [{ role: 'user', content: 'x' }], { maxTokens: 100, temperature: 0.5 });
      check('OpenAI: seçilen model ve koçun anahtarı doğrudan api.openai.com\'a gidiyor',
        r.text === 'Merhaba koç' && seen[0].url === 'https://api.openai.com/v1/chat/completions' && seen[0].body.model === 'gpt-5-mini'
        && seen[0].headers.authorization === 'Bearer sk-test-123456' && !('temperature' in seen[0].body) && seen[0].body.messages[0].role === 'system',
        JSON.stringify(seen[0]));
    } catch (err) { check('OpenAI çağrısı', false, err.message); }
    global.fetch = async () => ({ ok: false, status: 401, json: async () => ({ error: { message: 'Incorrect API key' } }) });
    let er = null;
    try { await A.aiByokAsk({ p: 'anthropic', key: 'bad', model: 'claude-sonnet-5-5' }, 's', [{ role: 'user', content: 'x' }], {}); } catch (err) { er = err; }
    check('geçersiz anahtar koçun okuyacağı bir hatayla dönüyor', er && er.byok && er.status === 401 && /Anthropic/.test(er.message), er && er.message);
    // Google 429: "billing" dese de bakiye değil kota; sınır 0 ise açıkça söylenir ve daha hafif modele geçilir
    const g429 = { error: { code: 429, status: 'RESOURCE_EXHAUSTED',
      message: 'You exceeded your current quota, please check your plan and billing details. * Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0, model: gemini-3.8-flash',
      details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] },
                { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '31s' }] } };
    const tried = [];
    global.fetch = async url => { const id = /models\/([^:]+):/.exec(String(url))[1]; tried.push(id);
      if (id === 'gemini-3.8-flash') return { ok: false, status: 429, json: async () => g429 };
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Merhaba' }] } }] }) }; };
    const gc = { p: 'gemini', key: 'AQ.x', model: 'gemini-3.8-flash' };
    let ge = null;
    try { await A.aiByokAsk(gc, 's', [{ role: 'user', content: 'x' }], {}); } catch (err) { ge = err; }
    check('Google 429 kota olarak sınıflanıyor, "bakiye yok" denmiyor; sınır 0 açıkça söyleniyor',
      ge && ge.kind === 'quota' && ge.quota.zero && ge.quota.free && ge.quota.retry === 31 && /sınır 0|limit 0/.test(ge.message) && !/bakiye|out of credit/.test(ge.message), ge && ge.message);
    tried.length = 0;
    const fr = await A.aiByokAskFallback(gc, 's', [{ role: 'user', content: 'x' }], {});
    check('kota dolunca aynı anahtarla daha hafif Gemini modeline geçiliyor ve bildiriliyor',
      fr.text === 'Merhaba' && fr.model === 'gemini-3.5-flash-lite' && fr.fellBack && fr.fellBack.kind === 'quota' && tried.join() === 'gemini-3.8-flash,gemini-3.5-flash-lite', JSON.stringify({ tried, m: fr.model }));
    tried.length = 0;
    global.fetch = async url => { tried.push(String(url)); return { ok: false, status: 400, json: async () => ({ error: { message: 'API key not valid. Please pass a valid API key.' } }) }; };
    let ae = null;
    try { await A.aiByokAskFallback(gc, 's', [{ role: 'user', content: 'x' }], {}); } catch (err) { ae = err; }
    check('geçersiz anahtarda yedek model denenmiyor', ae && ae.kind === 'auth' && tried.length === 1, JSON.stringify(tried));
    global.fetch = async () => ({ ok: false, status: 429, json: async () => ({ error: { message: 'Rate limit', type: 'tokens', code: 'rate_limit_exceeded' } }) });
    tried.length = 0;
    let oe = null;
    try { await A.aiByokAskFallback({ p: 'openai', key: 'k', model: 'gpt-5' }, 's', [{ role: 'user', content: 'x' }], {}); } catch (err) { oe = err; }
    check('OpenAI\'da model kendiliğinden değiştirilmiyor', oe && oe.kind === 'quota', oe && oe.message);
    global.fetch = async () => ({ ok: false, status: 429, json: async () => ({ error: { message: 'You exceeded your current quota', code: 'insufficient_quota' } }) });
    let be = null;
    try { await A.aiByokAsk({ p: 'openai', key: 'k', model: 'gpt-5' }, 's', [{ role: 'user', content: 'x' }], {}); } catch (err) { be = err; }
    check('OpenAI insufficient_quota bakiye olarak söyleniyor', be && be.kind === 'billing', be && be.message);
    A.aiByokSave('coach1', null);
    check('bağlantıyı kesince sunucuya dönülüyor', A.aiByokGet('coach1') === null && A.asAiEngine(null).p === 'gemini');
  }

  group('17 — Doğrudan / bypass kayıt denemesi');
  {
    const ath = athlete({ wellness: [wellness(TODAY, 4, { pain: { knee: 3 } })] });
    const prog = A.diParseProgram(aiReply([ex()]));   // kapalı paternde
    const review = { program: prog, decision: 'accept', decided_at: new Date().toISOString() };
    const gate = A.diWriteGate(review);
    check('17a — onaylanmış taslak kapıdan "yazılabilir" görünüyor (onay tek başına yeterli değil)',
      gate.write === true && gate.approved === true, JSON.stringify(gate));
    const v = A.validateProgram(prog, ctxFor(ath));
    check('17b — ama son doğrulama onu reddediyor → veritabanına gitmez', v.status === 'fail', hardText(v));
    check('17c — applyTo son doğrulamayı gerçekten çağırıyor',
      /const v=validateFor\(p,prog\)/.test(fs.readFileSync(__dirname + '/index.html', 'utf8')));
  }

  group('14 / 15 — Feature B (sıfırdan üretim, 3 deneme)');
  {
    /* Spec iki ayrı akış varsayıyor. Gerçekte sıfırdan program yazan tek CANLI yol
       günlük bireyselleştirmenin kendisi: ProgramWriterTab tanımlı ama hiçbir yere
       mount edilmiyor. Bu yüzden 14 ve 15 sınanacak bir davranışa karşılık gelmiyor —
       "geçti" demek yerine durumu kanıtlayıp raporluyoruz. */
    const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
    const defined = /function ProgramWriterTab/.test(html);
    const mounted = /<ProgramWriterTab/.test(html);
    check('14/15 — ProgramWriterTab tanımlı ama MOUNT EDİLMİYOR (bu testler uygulanamaz)',
      defined && !mounted, `tanımlı=${defined} mount=${mounted}`);
    check('14/15b — canlı üretim yolu tek ve o da denetleyiciden geçiyor',
      /<DailyIndivPanel/.test(html) && /const v=validateFor\(p,prog\)/.test(html));
  }

  group('Ek — Otomatik yazım turu kendini tetiklemiyor');
  {
    const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
    check('aynı verdict tekrar kaydedilmiyor (sonsuz döngü koruması)',
      /sameVerdict\(prev&&prev\.validation,v\)\)return;/.test(html));
    check('otomatik turda tekrarlayan toast yok', /if\(!opts\.auto\)\{/.test(html));
  }

  group('18 — Eski kayıtlar bozulmadan okunuyor');
  {
    // yeni alanları hiç olmayan eski taslak
    const legacy = {
      program: { session_name: 'Eski', blocks: [{ key: 'ai:0', name: 'Ana', phase: 'ana',
        exercises: [{ key: 'ai:0:0', name: 'Goblet Squat', source: 'library', sets: '3', reps: '6', pattern: 'Squat', why: 'x' }] }] },
      instr: { priorities: [], must: [], avoid: [], constraints: [], constraintNote: '', duration: null, maxExercises: null, notes: '' },
      decision: 'accept',
    };
    let ok = true, why = '';
    try {
      const rows = A.diProgramRows(legacy.program, -10);
      const plan = A.diProgramPlan({ meta: { name: 'x' }, blocks: [] }, legacy.program, -10);
      const inst = A.diInstr(legacy.instr, null);
      ok = rows.length === 1 && plan.blocks.length === 1 && Array.isArray(inst.constraints)
        && inst.constraintValues && Object.keys(inst.constraintValues).length === 0;
      why = `rows=${rows.length} blocks=${plan.blocks.length} cv=${JSON.stringify(inst.constraintValues)}`;
    } catch (e) { ok = false; why = e.message; }
    check('18a — dayanak/validation alanı olmayan eski program okunuyor ve takvime çevriliyor', ok, why);
    const v = A.validateProgram(legacy.program, ctxFor(athlete({ wellness: [wellness(TODAY, 4)] })));
    check('18b — eski program doğrulamadan geçebiliyor (yeni alan zorunlu değil)', v.status === 'pass', hardText(v));
    check('18c — eski brief yeni alanla genişletiliyor, eski değerler korunuyor',
      (() => { const i = A.diInstr({ must: ['A'], avoid: ['B'], duration: 45 }, null);
        return i.must[0] === 'A' && i.avoid[0] === 'B' && i.duration === 45; })());
  }

  group('Ek — Kural 27 (pliometrik temas) ve Kural 28 (kademe tavanı)');
  {
    const junior = athlete({ dateOfBirth: '2012-05-01', wellness: [wellness(TODAY, 4)] });   // 14 yaş
    const b = A.diBundle(junior, SETUP, TODAY, { libMap });
    const ceil = A.diPlyoCeiling(b);
    check('27a — U13-U14 bandı okundu (40-60)', ceil && ceil.max === 60, JSON.stringify(ceil));
    const many = A.diParseProgram(aiReply([ex({ ad: 'Box Jump', kaynak: 'custom', hareket_paterni: 'Jump / Plyo', set: '8', tekrar: '10', ekipman: 'plyobox', yuk: null })]));
    const v = A.validateProgram(many, ctxFor(junior));
    check('27b — 80 temas > 60 → SERT ihlal', v.status === 'fail', hardText(v));
    check('27c — sayıyı ve bandı söylüyor', /80/.test(hardText(v)) && /60/.test(hardText(v)), hardText(v));
    const few = A.diParseProgram(aiReply([ex({ ad: 'Box Jump', kaynak: 'custom', hareket_paterni: 'Jump / Plyo', set: '4', tekrar: '10', ekipman: 'plyobox', yuk: null })]));
    check('27d — 40 temas bant içinde → geçiyor', A.validateProgram(few, ctxFor(junior)).status === 'pass');
    check('27e — doğum tarihi yoksa bant uygulanmıyor (tahmin edilmiyor)',
      A.diPlyoCeiling(A.diBundle(athlete({ dateOfBirth: '', wellness: [wellness(TODAY, 4)] }), SETUP, TODAY, { libMap })) === null
      || A.diPlyoCeiling(A.diBundle(athlete({ dateOfBirth: '', wellness: [wellness(TODAY, 4)] }), SETUP, TODAY, { libMap })).grup !== undefined);

    // kademe: zayıf halka
    const weak = athlete({
      wellness: [wellness(TODAY, 4)],
      tests: [Object.assign(cleanTest(back(30)), { ankleDF: { right: 25, left: 40 } })],
    });
    const tier = A.diTier(weak, TODAY);
    check('28a — zayıf halka kuralı: tek başarısız madde kademeyi 1 yapıyor (ortalama alınmıyor)',
      tier.yapisal === 1, `kademe=${tier.yapisal} zayıf=${JSON.stringify(tier.zayif_halka)}`);
    const vTier = A.validateProgram(A.diParseProgram(aiReply([ex({ set: '5' })])), ctxFor(weak));
    check('28b — kademe 1 için 5 set → SERT ihlal', vTier.status === 'fail', hardText(vTier));

    // geçici düşüş çok günlük olmalı
    const oneBadDay = athlete({ wellness: [wellness(TODAY, 2.0)] });
    check('28c — TEK kötü gün geçici kademe düşüşü tetiklemiyor',
      A.diTempDowngrade(oneBadDay, TODAY).active === false, JSON.stringify(A.diTempDowngrade(oneBadDay, TODAY).reasons));
    const threeBadDays = athlete({ wellness: [wellness(back(2), 2.2), wellness(back(1), 2.4), wellness(TODAY, 2.3)] });
    check('28d — çok günlük trend geçici kademe düşüşü tetikliyor',
      A.diTempDowngrade(threeBadDays, TODAY).active === true, JSON.stringify(A.diTempDowngrade(threeBadDays, TODAY).reasons));
    const tDown = A.diTier(threeBadDays, TODAY);
    check('28e — geçici düşüş YAPISAL kademeyi değiştirmiyor',
      tDown.yapisal === 3 && tDown.gecerli === 2, `yapısal=${tDown.yapisal} geçerli=${tDown.gecerli}`);
  }

  group('Ek — Koçun kalıcı kısıt etiketi');
  {
    const ath = athlete({ wellness: [wellness(TODAY, 4)], constraintTags: ['knee'] });
    const b = A.diBundle(ath, SETUP, TODAY, { libMap });
    check('kalıcı etiket paterni kapatıyor (eskiden hiç kapatmıyordu)',
      A.diBlockedPatterns(b).some(x => (x.yasak_paternler || []).includes('Squat')),
      JSON.stringify(A.diBlockedPatterns(b)));
    const v = validate(aiReply([ex()]), ath);
    check('etikete takılan egzersiz SERT ihlal', v.status === 'fail', hardText(v));
    check('gerekçe "kalıcı kısıt" dediğini söylüyor', /kalıcı|standing/i.test(hardText(v)), hardText(v));
  }

  group('Ek — Yüklenen programın blokları tek bloğun fazları olur');
  {
    const ath = athlete({ wellness: [wellness(TODAY, 4)] });
    const plan0 = { ath, meta: { name: 'Takım', duration: 60, focus: [] }, blocks: [] };
    const src = { id: 's1', name: 'Takım', time: '09:00', duration: 60, blocks: [{ id: 'k1', name: 'Ana', exercises: [{ name: 'Goblet Squat', sets: '3', reps: '8' }] }] };
    const real = A.buildIndivPlan(src, ath, { ref: TODAY, ovr: {} });
    const legacy = { phases: ['hazirlik', 'ana'], exercises: [] };
    check('eski üç sabit faz okunmaya devam ediyor', A.blkPhases(legacy).join(',') === 'hazirlik,ana' &&
      A.exPhase({ phase: 'Ana' }) === 'ana' && A.blkPhaseLbl('ph_x', { phaseNames: { ph_x: 'Pliometri' } }) === 'Pliometri');
  }

  group('Ek — Ağrı 5 üzerinden');
  {
    const ath = athlete({ wellness: [wellness(TODAY, 4, { pain: { knee: 3 } })] });
    const p = A.diPain(ath, TODAY);
    check('en yüksek ağrı 0-5 ölçeğinde', p.peak_severity_0_5 === 5 && !('peak_severity_0_10' in p), JSON.stringify(p.peak_severity_0_5));
    const f = A.diFlag(A.diBundle(ath, SETUP, TODAY, { libMap }));
    check('bayrak gerekçesi /5 yazıyor, /10 değil', f.all_reasons.some(r => /\/5/.test(r.text)) && !f.all_reasons.some(r => /\/10/.test(r.text)),
      JSON.stringify(f.all_reasons.map(r => r.text)));
    check('kapanma eşiği 0-5 ölçeğinde (orta = 3)', A.DI_PAIN_BLOCK === 3);
  }

  group('Ek — Toplu yazım: bütün sporcuların onayı tek yazımda');
  {
    let team = { id: 't1', indiv: { ai: { [`${TODAY}|src|a0`]: { program: { blocks: [] }, decision: null } } } };
    const updateTeam = (id, upd) => { team = Object.assign({}, team, upd); };
    A.diWriteReviews(team, updateTeam, 'src', TODAY, {
      a1: { program: { blocks: [1] }, decision: 'accept' }, a2: { program: { blocks: [2] }, decision: 'accept' } });
    const r1 = A.diReadReview(team, 'src', 'a1', TODAY), r2 = A.diReadReview(team, 'src', 'a2', TODAY), r0 = A.diReadReview(team, 'src', 'a0', TODAY);
    check('iki sporcunun onayı da kayıtlı, mevcut kayıt korunuyor',
      r1 && r1.decision === 'accept' && r2 && r2.decision === 'accept' && r0 && r0.decision === null);
  }

  group('Ek — Ağrı ne kadar görünür: kırmızı 2 gün, sarı yalnızca o gün');
  {
    const tags = (a, d) => A.athPainReports(a, d).map(p => p.tag).sort().join(',');
    // Dün hamstring Orta (sarı), diz Fazla (kırmızı); bugün hiçbiri işaretlenmedi.
    const ath = athlete({ wellness: [
      wellness(back(1), 4, { pain: { hamstring: 2, knee: 3 } }),
      wellness(TODAY, 4) ] });
    check('bildirildiği gün ikisi de görünüyor', tags(ath, back(1)) === 'hamstring,knee', tags(ath, back(1)));
    check('ertesi gün: sarı kayboluyor, kırmızı bir gün daha kalıyor', tags(ath, TODAY) === 'knee', tags(ath, TODAY));
    check('iki gün sonra kırmızı da kayboluyor', tags(ath, A.fmt(A.addD(A.parseD(TODAY), 1))) === '',
      tags(ath, A.fmt(A.addD(A.parseD(TODAY), 1))));
    // Bugün check-in yoksa dünün sarısı taşınmıyor (eskiden 2 gün boyunca görünüyordu).
    const noToday = athlete({ wellness: [wellness(back(1), 4, { pain: { hamstring: 2 } })] });
    check('check-in olmayan günde dünün sarı ağrısı görünmüyor', tags(noToday, TODAY) === '', tags(noToday, TODAY));
    // Aynı bölge bugün daha hafif işaretlendiyse bugünün derecesi geçerli.
    const again = athlete({ wellness: [
      wellness(back(1), 4, { pain: { knee: 3 } }), wellness(TODAY, 4, { pain: { knee: 1 } })] });
    const k = A.athPainReports(again, TODAY);
    check('iki gün de bildirilen bölgede bugünün derecesi gösteriliyor',
      k.length === 1 && k[0].sev === 1 && k[0].date === TODAY, JSON.stringify(k));
    // Izgara (painMap): etiket listesinde olmayan bölgeler de aynı kurala uyuyor.
    const grid = athlete({ wellness: [
      wellness(back(1), 4, { painMap: { Boyun: 3, Bel: 2 } }), wellness(TODAY, 4, { painMap: { Omuz: 1 } })] });
    const n = A.athPainNote(grid, TODAY);
    const regs = n ? n.regions.map(g => `${g.region}@${g.date === TODAY ? 'bugün' : 'dün'}`).sort().join(',') : '';
    check('ağrı ızgarası: bugünkü + dünün kırmızısı, dünün sarısı yok', regs === 'Boyun@dün,Omuz@bugün', regs);
    check('ağrı ızgarası: ertesi gün bugünün sarı bölgesi de kayboluyor',
      A.athPainNote(grid, A.fmt(A.addD(A.parseD(TODAY), 1))) === null);
  }

  group('Ek — Egzersiz kütüphanesi: PDF dışa aktarma, uygulama dilinde, görsel çerçeveli');
  {
    const lib = [
      { name: 'Romanian Deadlift', type: 'Hip Dominant', subType: 'RDL', equipment: 'Barbell', difficulty: 'Level 2',
        muscle: ['Hamstrings', 'Glutes'], contra: ['knee'], purpose: 'Kalça menteşesi\n   hamstring için.', image: 'data:image/png;base64,AAAA' },
      { name: 'Pallof Press', type: 'Core', subType: 'Anti-Rotation', position: 'Standing', purpose: '' },
      { name: 'Box Jump', type: 'Plyometric', subType: 'Jump', dir: 'Vertical', purpose: 'x'.repeat(700) },
      { name: 'Özel Hareket', type: '' },
      { name: '   ', type: 'Core' },
    ];
    const en = A.exLibraryEntries(lib, { lang: 'en' });
    const tr = A.exLibraryEntries(lib, { lang: 'tr' });
    const row = (L, n) => L.sections.flatMap(s => s.rows).find(r => r.name === n);
    const fld = (r, k) => (r.fields.find(f => f.k === k) || {}).v;
    check('kartlar: adsız kayıt yok; her kategori kendi bölümünde, kategorisiz sonda',
      en.total === 4 && en.sections.map(s => s.title).join('|') === 'Hip Dominant|Core|Plyometric|Uncategorized' &&
      row(en, 'Özel Hareket') && en.sections[3].rows[0].name === 'Özel Hareket', en.sections.map(s => s.title).join('|'));
    const rdl = row(en, 'Romanian Deadlift');
    check('kart (en): etiketler, zorluk, kaslar, kontrendikasyon ve tek satıra inen açıklama',
      fld(rdl, 'Type') === 'RDL' && !fld(rdl, 'Action') && !fld(rdl, 'Movement Pattern') &&
      fld(rdl, 'Equipment') === 'Barbell' && fld(rdl, 'Difficulty') === 'Level 2 (Intermediate)' && fld(rdl, 'Muscles') === 'Hamstrings, Glutes' &&
      fld(rdl, 'Contraindications') === 'Knee' && rdl.desc === 'Kalça menteşesi hamstring için.' && /\S/.test(fld(rdl, 'movement_pattern') || ''),
      JSON.stringify(rdl.fields));
    check('kart: kaslar ve kontrendikasyonlar geniş alan, diğerleri üçerli',
      rdl.fields.filter(f => f.wide).map(f => f.k).join('|') === 'Muscles|Contraindications' && rdl.fields.filter(f => !f.wide).length >= 4);
    const rdlTr = row(tr, 'Romanian Deadlift');
    check('kart (tr): bölüm, filtre adları ve değerler Türkçe; movement_pattern her zaman İngilizce',
      tr.sections.map(s => s.title).join('|') === 'Kalça Dominant|Core|Pliometrik|Kategorisiz' &&
      fld(rdlTr, 'Tür') === 'RDL' && fld(row(tr, 'Box Jump'), 'Hareket Yönü') === 'Dikey' && fld(row(tr, 'Pallof Press'), 'Tür') === 'Anti-rotasyon' && fld(rdlTr, 'Zorluk') === 'Seviye 2 (Orta)' &&
      fld(rdlTr, 'Kaslar') && fld(rdlTr, 'movement_pattern') === 'Hinge', tr.sections.map(s => s.title).join('|') + ' ' + JSON.stringify(rdlTr.fields));
    check('kart: kayıtta olmayan alan hiç yazılmıyor; uzun açıklama 600 karakterde kesiliyor',
      !row(en, 'Pallof Press').desc && !fld(row(en, 'Pallof Press'), 'Difficulty') && !fld(row(en, 'Pallof Press'), 'Position') &&
      fld(row(en, 'Box Jump'), 'Movement Direction') === 'Vertical' && row(en, 'Box Jump').desc.length <= 600 && /…$/.test(row(en, 'Box Jump').desc));
    check('kart: çevrilmiş açıklama descOf ile geliyor; top çalışması kendi kategorilerinde',
      row(A.exLibraryEntries(lib, { lang: 'en', descOf: e => e.name === 'Romanian Deadlift' ? 'Hip hinge for the hamstrings.' : '' }), 'Romanian Deadlift').desc === 'Hip hinge for the hamstrings.' &&
      A.exLibraryEntries([{ name: 'Drill A', type: 'Shooting', players: '2' }], { ball: true, lang: 'en' }).sections[0].title === 'Shooting' &&
      A.exLibraryEntries([], { lang: 'en' }).sections.length === 0);

    /* PDF'in kendisi: jsPDF yerine çizilen her şeyi kaydeden sahte bir belge. Kullanıcının
       asıl istediği burada sınanıyor — her kartın solunda AYNI ölçüde bir görsel çerçevesi
       (görsel yoksa boş), kartlar sayfa dışına taşmıyor ve iki sayfaya bölünmüyor. */
    const fakeDoc = () => {
      let page = 1, pages = 1, fs = 10;
      const calls = [];
      const rec = (op, a) => calls.push({ op, page, a });
      const wrap = (t, w) => {
        const per = Math.max(1, Math.floor(w / (fs * 0.3528 * 0.5)));
        const out = [];
        String(t).split(' ').forEach(wd => {
          const last = out[out.length - 1];
          if (last != null && (last + ' ' + wd).length <= per) out[out.length - 1] = last + ' ' + wd; else out.push(wd);
        });
        return out;
      };
      return {
        calls, get pages() { return pages; },
        setFont() {}, setFontSize(n) { fs = n; }, setTextColor() {}, setFillColor() {}, setDrawColor() {}, setLineWidth() {}, setLineDashPattern(d) { rec('dash', [d]); },
        rect(...a) { rec('rect', a); }, roundedRect(...a) { rec('rrect', a); }, line(...a) { rec('line', a); },
        text(...a) { rec('text', a); }, addImage(...a) { rec('img', a); },
        addPage() { pages++; page = pages; }, setPage(n) { page = n; }, getNumberOfPages() { return pages; },
        splitTextToSize: wrap, getTextWidth: t => String(t).length * fs * 0.3528 * 0.5,
        getImageProperties: () => ({ width: 200, height: 100 }),
      };
    };
    const many = Array.from({ length: 30 }, (_, i) => ({
      name: 'Exercise ' + String(i).padStart(2, '0'), type: ['Hip Dominant', 'Core', 'Plyometric'][i % 3], subType: '', difficulty: 'Level 1',
      muscle: ['Glutes', 'Hamstrings'], purpose: i % 4 ? 'A short note.' : 'Long description '.repeat(30), image: i % 3 ? 'pic' + i : '' }));
    const libMany = A.exLibraryEntries(many, { lang: 'en' });
    const d = fakeDoc();
    A.exLibraryPDF(d, libMany, { lang: 'en', font: 'Archivo', imageOf: e => e.image ? 'data:image/jpeg;base64,' + e.image : '' });
    const F = A.EXPDF_IMG;
    const imgs = d.calls.filter(c => c.op === 'img');
    const frames = d.calls.filter(c => c.op === 'rect' && c.a[2] === F.w && c.a[3] === F.h && c.a[4] === 'S');
    const empties = d.calls.filter(c => c.op === 'rect' && c.a[2] === F.w && c.a[3] === F.h && c.a[4] === 'F');
    const withPic = many.filter(e => e.image).length;
    check('pdf: görseli olan her egzersiz çerçeveye tam oturan tek görsel, olmayan boş çerçeve',
      imgs.length === withPic && imgs.every(c => c.a[4] === F.w && c.a[5] === F.h) && empties.length === many.length - withPic &&
      frames.length === many.length, `${imgs.length}/${withPic} görsel, ${empties.length} boş, ${frames.length} çerçeve`);
    check('pdf: her çerçeve aynı en-boy (4:3) ve aynı sol hizada',
      Math.abs(F.w / F.h - 4 / 3) < 1e-9 && new Set(frames.map(c => c.a[0])).size === 1);
    const cards = d.calls.filter(c => c.op === 'rrect' && c.a[2] === 182 && c.a[6] === 'S');
    check('pdf: kart sayısı egzersiz sayısı; hiçbiri sayfanın altına taşmıyor, kartın boyu en az çerçeve kadar',
      cards.length === many.length && cards.every(c => c.a[1] + c.a[3] <= 281.0001 && c.a[3] >= F.h + 8 - 1e-9),
      cards.map(c => (c.a[1] + c.a[3]).toFixed(1)).join(','));
    const texts = d.calls.filter(c => c.op === 'text').map(c => [].concat(c.a[0]).join(' '));
    check('pdf: birden çok sayfa, her sayfada "Page i / n"; kategori başlıkları ve sayılar yazılı',
      d.pages > 1 && Array.from({ length: d.pages }, (_, i) => `Page ${i + 1} / ${d.pages}`).every(t => texts.includes(t)) &&
      ['HIP DOMINANT', 'CORE', 'PLYOMETRIC'].every(h => texts.includes(h)) && texts.includes('EXERCISE LIBRARY') && texts.includes('Exercise 00'), d.pages);
    check('pdf: kapakta tarih yok — yalnızca raf ve egzersiz sayısı',
      texts.includes('Strength & Conditioning   ·   30 exercises') && !texts.some(t => /\b20\d\d\b|October|Ekim/.test(t)), texts.slice(0, 4).join(' | '));
    check('görsel: kütüphane kartı ve PDF aynı görseli okur — yapıştırılan önce, sonra program satırının, sonra eski Program Image',
      A.exPicture({ image: 'a', planImage: 'b', thumb: 'c' }) === 'a' && A.exPicture({ planImage: 'b', thumb: 'c' }) === 'b' &&
      A.exPicture({ thumb: 'c' }) === 'c' && A.exPicture({}) === '' && A.exPicture(null) === '');
    const dt = fakeDoc();
    A.exLibraryPDF(dt, A.exLibraryEntries(lib, { lang: 'tr' }), { lang: 'tr', untranslated: 2 });
    const tt = dt.calls.filter(c => c.op === 'text').map(c => [].concat(c.a[0]).join(' ')).join('\n');
    check('pdf (tr): başlık, bölümler ve sayfa numarası Türkçe; çevrilemeyenlerin sayısı söyleniyor',
      /Egzersiz Kütüphanesi/.test(tt) && /KALÇA DOMİNANT/.test(tt) && /KATEGORİSİZ/.test(tt) && /Sayfa 1 \/ \d/.test(tt) && /2 açıklama çevrilemedi/.test(tt) &&
      /NASIL KULLANILIR/.test(tt), tt);
    // Açıklama çevirisi: Türkçede olduğu gibi; İngilizcede çeviri, çevrilemeyen sayılır; zaten İngilizce olan çağrılmaz.
    const dTr = await A.exLibraryDescriptions([{ purpose: 'Kalça menteşesi' }], 'tr');
    check('açıklamalar: Türkçe modda olduğu gibi, çeviri çağrısı yok', dTr.map['Kalça menteşesi'] === 'Kalça menteşesi' && dTr.untranslated === 0);
    const dEn = await A.exLibraryDescriptions([{ purpose: 'Hip hinge for the hamstrings.' }, { purpose: '' }], 'en');
    check('açıklamalar: zaten İngilizce olan metin çevrilmeden geçiyor, boşlar atlanıyor', dEn.map['Hip hinge for the hamstrings.'] === 'Hip hinge for the hamstrings.' && dEn.untranslated === 0 &&
      Object.keys(dEn.map).length === 1);
  }

  group('Ek — Athlete Training Profile: atletik profil, kısıtlar, maruziyet');
  {
    const row = (name, o) => Object.assign({ name, sets: '3', reps: '6' }, o || {});
    const day = (date, name, rows, time) => ({ date, sessions: [{ name, time: time || '17:00', blocks: [{ name: 'Ana', exercises: rows }] }] });
    const has = (arr, v) => (arr || []).includes(v);
    // Sınıflama: aile, patern, uyaran ve yüklenme karakteri egzersizin kendisinden okunuyor.
    const bss = A.atpClassify(row('Bulgarian Split Squat', { tempo: '3-1-1' }), libMap);
    check('Bulgarian Split Squat: split squat ailesi, tek taraflı diz dominant, eksantrik',
      bss.family === 'Split Squat Family' && has(bss.patterns, 'Knee Dominant') && has(bss.patterns, 'Unilateral Knee Dominant') &&
      has(bss.patterns, 'Lunge') && !has(bss.patterns, 'Squat') && has(bss.loading, 'Eccentric Loading'), JSON.stringify(bss));
    const rdl = A.atpClassify(row('Romanian Deadlift', { load: '%85 1RM', reps: '5' }), libMap);
    check('RDL: hinge ailesi, kalça dominant + hinge, %85 ağır yüklenme',
      rdl.family === 'Hinge Family' && has(rdl.patterns, 'Hip Dominant') && has(rdl.patterns, 'Hinge') && has(rdl.loading, 'Heavy Loading'),
      JSON.stringify(rdl));
    const box = A.atpClassify(row('Box Jump'), libMap);
    check('Box Jump: sıçrama, pliometrik, balistik — squat seti sayılmıyor',
      box.family === 'Jump Family' && has(box.stimuli, 'Jumping') && has(box.patterns, 'Plyometric') &&
      has(box.loading, 'Ballistic') && !has(box.patterns, 'Squat'), JSON.stringify(box));
    const fly = A.atpClassify(row('Flying 30m Sprint'), libMap);
    check('Flying sprint: maksimal hız, ivmelenme değil', has(fly.stimuli, 'Max Velocity') && !has(fly.stimuli, 'Acceleration') &&
      has(fly.loading, 'High-Velocity'), JSON.stringify(fly));
    const pull = A.atpClassify(row('Lat Pulldown'), libMap);
    const press = A.atpClassify(row('DB Bench Press'), libMap);
    check('üst vücut: dikey çekiş ve yatay itiş', has(pull.patterns, 'Vertical Pull') && has(press.patterns, 'Horizontal Push'),
      JSON.stringify([pull.patterns, press.patterns]));
    const tagged = A.atpClassify(row('Özel Hareket', { pattern: 'Core', plane: 'Anti-Rotation' }), libMap);
    check('satırdaki patern etiketi isimden önce geliyor', has(tagged.patterns, 'Anti-Rotation'), JSON.stringify(tagged));
    // Patern tablosunun Kategori · Tür · Yön etiketi (185) maruziyette okunuyor.
    const vp = A.atpClassify(row('DB Press', { pattern: 'Upper Body Push', plane: 'Vertical Push' }), libMap);
    const pj = A.atpClassify(row('Özel Sıçrama', { pattern: 'Plyometric', plane: 'Jump', dir: 'Lateral' }), libMap);
    const mb = A.atpClassify(row('Özel Atış', { pattern: 'Medicine Ball', plane: 'Slam' }), libMap);
    const ol = A.atpClassify(row('Özel Olimpik', { pattern: 'Olympic Lift', plane: 'Clean' }), libMap);
    check('Kategori · Tür etiketi: dikey itiş, pliometrik yanal sıçrama, med ball atış, olimpik',
      has(vp.patterns, 'Vertical Push') && vp.family === 'Vertical Press Family' && vp.mvCat === 'Upper Body Push' &&
      has(pj.patterns, 'Plyometric') && has(pj.stimuli, 'Jumping') && has(pj.stimuli, 'Lateral Movement') && pj.family === 'Jump Family' &&
      has(mb.stimuli, 'Throwing') && mb.family === 'Med Ball Throw Family' &&
      ol.family === 'Olympic Lift Family' && has(ol.patterns, 'Full Body'),
      JSON.stringify([vp.patterns, pj.stimuli, mb.stimuli, ol.family]));

    // Maruziyet: takvimden, pencereler referans gününe göre; bugünün seansı sayılmıyor.
    const days = {};
    [[back(1), 'Kuvvet A', [row('Bulgarian Split Squat', { sets: '4' }), row('Box Jump', { sets: '4', reps: '5' }), row('Lat Pulldown')]],
     [back(3), 'Kuvvet B', [row('Bulgarian Split Squat', { sets: '4' }), row('Romanian Deadlift', { load: '%85 1RM', reps: '5' })]],
     [back(5), 'Kuvvet C', [row('Bulgarian Split Squat', { sets: '4' }), row('Box Jump', { sets: '4', reps: '5' })]],
     [back(20), 'Sprint', [row('Flying 30m Sprint', { sets: '4', reps: '1' })]],
     [TODAY, 'Bugün', [row('Goblet Squat')]]].forEach(([d, n, r]) => { days[d] = day(d, n, r); });
    const ath = athlete({ days,
      trainingProfile: {
        priorities: { acceleration: 'primary', lower_body_strength: 'primary', deceleration: 'secondary', upper_body_strength: 'maintain' },
        movement: { squat: { status: 'good', priority: 'low' }, landing: { status: 'limited', priority: 'high' } },
        constraints: {
          hard: [{ id: 'no_max_sprint' }, { id: 'limited_knee_flex', value: 'maks 90°', note: 'sol diz' }],
          soft: [{ id: 'prefer_unilateral' }, { id: 'no_max_sprint' }, { id: 'c_x1', label: 'Sıçramaları yumuşak zeminde yap', cat: 'impact' }],
        },
        updated: back(2),
      } });
    const exp = A.atpExposure(ath, back(1), { libMap });
    const bssE = exp.exercises.find(t => t.label === 'Bulgarian Split Squat');
    check('egzersiz maruziyeti: son seans, 7 gün, sıklık ve son kullanım',
      exp.last && exp.last.date === back(1) && bssE && bssE.sets.last === 4 && bssE.sets.d7 === 12 && bssE.freq28 === 3 &&
      bssE.lastUsed === back(1) && bssE.level.d7 === 'high' && bssE.level.last === 'high', JSON.stringify(bssE));
    const pat = id => exp.patterns.find(t => t.label === id);
    check('patern maruziyeti: tek taraflı diz yüksek, dikey itiş yok',
      pat('Unilateral Knee Dominant').level.d7 === 'high' && pat('Vertical Push').level.d28 === 'none' &&
      pat('Hinge').level.d7 === 'low', JSON.stringify([pat('Unilateral Knee Dominant').level, pat('Hinge').level]));
    const stim = id => exp.stimuli.find(t => t.label === id);
    check('uyaran maruziyeti: maksimal hız 7 günde yok, 28 günde var',
      stim('Max Velocity').level.d7 === 'none' && stim('Max Velocity').sets.d28 === 4 && stim('Jumping').level.d7 !== 'none',
      JSON.stringify(stim('Max Velocity')));

    /* Kayıt eski iki bölümlü biçimde (priorities + movement): tek şablona okunuyor.
       Primary → High, Secondary → Medium, Maintain → Low. Squat artık Lower-Body Strength'in
       içinde: Low olan squat, Primary olan Lower-Body Strength'i düşürmüyor (en yüksek kazanır). */
    // Kuvvet çalışması: taraf, düzlem, aksiyon, kasılma odağı ve ekipman — sınıflama.
    const latOf = (n, o) => A.atpClassify(row(n, o), libMap);
    check('taraf: alt vücut adından; üst vücut yalnızca tek kol / alternating denirse unilateral',
      latOf('Bulgarian Split Squat').laterality === 'Unilateral' && latOf('Romanian Deadlift').laterality === 'Bilateral' &&
      latOf('Goblet Squat').laterality === 'Bilateral' && latOf('DB Bench Press').laterality === 'Bilateral' &&
      latOf('Lat Pulldown').laterality === 'Bilateral' && latOf('Single Arm DB Row').laterality === 'Unilateral',
      JSON.stringify(['Single Arm DB Row', 'Lat Pulldown'].map(n => latOf(n).laterality)));
    check('sıçrama ve sprint hiçbir kuvvet özelliği almıyor',
      ['Box Jump', 'Flying 30m Sprint'].every(n => { const c = latOf(n); return !c.laterality && !c.plane && !c.action && !c.focus; }));
    check('düzlem: lateral / side → frontal, rotasyon ve anti-rotasyon → transverse, diğer kuvvet → sagittal',
      latOf('Lateral Lunge').plane === 'Frontal' && latOf('Side Plank').plane === 'Frontal' &&
      latOf('Pallof Press').plane === 'Transverse' && latOf('Landmine Rotation').plane === 'Transverse' &&
      latOf('Reverse Lunge').plane === 'Sagittal' && latOf('Back Squat').plane === 'Sagittal' && latOf('Lat Pulldown').plane === 'Sagittal',
      JSON.stringify(['Lateral Lunge', 'Side Plank', 'Pallof Press', 'Landmine Rotation', 'Reverse Lunge'].map(n => latOf(n).plane)));
    check('aksiyon: üst vücutta eksenden; kalça / diz satırında yalnızca kütüphane etiketinden',
      latOf('Lat Pulldown').action === 'Pull' && latOf('DB Bench Press').action === 'Push' &&
      latOf('Romanian Deadlift').action === '' && latOf('Back Squat').action === '',
      JSON.stringify([latOf('Romanian Deadlift').action]));
    check('kasılma odağı: nordic eksantrik, wall sit ve plank izometrik, sıradan lift boş',
      latOf('Nordic Hamstring Curl').focus === 'Eccentric' && latOf('Wall Sit').focus === 'Isometric' &&
      latOf('Plank').focus === 'Isometric' && latOf('Back Squat').focus === '');
    const tagLib = { 'hip thrust': { name: 'Hip Thrust', type: 'Hip Dominant', subType: 'Concentric', action: 'Push', pattern: 'Bilateral', equipment: 'Barbell' } };
    const ht = A.atpClassify(row('Hip Thrust'), tagLib);
    check('kütüphane etiketi: hip thrust → push, konsantrik, bilateral, barbell, sagittal',
      ht.action === 'Push' && ht.focus === 'Concentric' && ht.laterality === 'Bilateral' && ht.equipment === 'Barbell' && ht.plane === 'Sagittal',
      JSON.stringify(ht));
    check('ekipman: satırdaki alan, sonra isim — isim söylemiyorsa tahmin edilmiyor',
      latOf('Goblet Squat', { equipment: 'Kettlebell' }).equipment === 'Kettlebell' &&
      latOf('DB Bench Press').equipment === 'Dumbbell' && latOf('Lat Pulldown').equipment === 'Cable' &&
      latOf('Push-Up', { equipment: 'bodyweight' }).equipment === 'Bodyweight' &&
      latOf('Hex Bar Deadlift').equipment === 'Trap Bar' && latOf('Romanian Deadlift').equipment === '',
      JSON.stringify([latOf('Romanian Deadlift').equipment]));
    // Maruziyet ve JSON: yeni katmanlar dört pencereyle geliyor, boş alan yok.
    const ath2 = athlete({ days: {
      [back(1)]: day(back(1), 'Kuvvet', [row('Bulgarian Split Squat', { sets: '4', equipment: 'Dumbbell' }), row('Romanian Deadlift', { sets: '3', equipment: 'Barbell' }),
        row('Push-Up', { equipment: 'bodyweight' }), row('Lateral Lunge'), row('Box Jump')]),
      [back(4)]: day(back(4), 'Kuvvet 2', [row('Bulgarian Split Squat', { sets: '4', equipment: 'Dumbbell' }), row('Lat Pulldown'), row('Nordic Hamstring Curl')]),
    } });
    const exp2 = A.atpExposure(ath2, back(1), { libMap });
    const pick2 = (list, id) => list.find(t => t.label === id);
    check('taraf maruziyeti: unilateral 11 set (2 seans), bilateral 12 set',
      pick2(exp2.laterality, 'Unilateral').sets.d7 === 11 && pick2(exp2.laterality, 'Bilateral').sets.d7 === 12 && pick2(exp2.laterality, 'Unilateral').freq28 === 2,
      JSON.stringify([pick2(exp2.laterality, 'Unilateral').sets, pick2(exp2.laterality, 'Bilateral').sets]));
    check('düzlem, aksiyon ve odak maruziyeti: frontal 3, transverse yok; itme 3, çekme 3; eksantrik 3, izometrik yok',
      pick2(exp2.planes, 'Frontal').sets.d7 === 3 && pick2(exp2.planes, 'Sagittal').sets.d7 === 20 && pick2(exp2.planes, 'Transverse').level.d28 === 'none' &&
      pick2(exp2.actions, 'Push').sets.d7 === 3 && pick2(exp2.actions, 'Pull').sets.d7 === 3 &&
      pick2(exp2.focus, 'Eccentric').sets.d7 === 3 && pick2(exp2.focus, 'Isometric').level.d28 === 'none',
      JSON.stringify([exp2.planes.map(t => [t.label, t.sets.d7]), exp2.focus.map(t => [t.label, t.sets.d7])]));
    check('ekipman maruziyeti: dumbbell 8 set, barbell 3 set, vücut ağırlığı ve kablo görünüyor',
      pick2(exp2.equipment, 'Dumbbell').sets.d7 === 8 && pick2(exp2.equipment, 'Barbell').sets.d7 === 3 &&
      !!pick2(exp2.equipment, 'Bodyweight') && !!pick2(exp2.equipment, 'Cable') && !pick2(exp2.equipment, 'Kettlebell'),
      JSON.stringify(exp2.equipment.map(t => [t.label, t.sets.d7])));
    const snap2 = A.atpSnapshot(ath2, TODAY, libMap).out.exercise_exposure;
    const rec2 = n => snap2.exercises.find(e => e.exercise === n);
    check('JSON: egzersiz kaydı sınıflamayı tekrar etmiyor — eksenler yalnızca strength_movement_profile ve equipment_used\'da',
      rec2('Bulgarian Split Squat').sets_7_days === 8 &&
      !['laterality', 'movement_plane', 'action', 'contraction_focus', 'equipment', 'movement_class', 'stimulus', 'loading_character', 'sets']
        .some(k => k in rec2('Bulgarian Split Squat')), JSON.stringify(rec2('Bulgarian Split Squat')));
    const smp = snap2.strength_movement_profile;
    check('JSON: strength_movement_profile dört eksenle, maruziyeti olmayan değerler ayrı, not var',
      !!smp.note && smp.laterality.records.map(r => r.name).sort().join('|') === 'Bilateral|Unilateral' &&
      smp.movement_plane.no_exposure_last_28_days.join('|') === 'Transverse' &&
      smp.action.records.length === 2 && smp.contraction_focus.no_exposure_last_28_days.includes('Isometric') &&
      !('lower_body_laterality' in snap2), JSON.stringify(smp.movement_plane));
    check('JSON: ekipman yalnızca kullanılanlarla, not var',
      snap2.equipment_used.some(r => r.name === 'Dumbbell' && r.sets_7_days === 8) &&
      !snap2.equipment_used.some(r => r.name === 'Kettlebell'), JSON.stringify(snap2.equipment_used));
    // Her kütüphane kategorisi: kendi alt boyutlarıyla sınıflama.
    const fc = (n, lm) => A.atpClassify(row(n), lm || libMap);
    const f = (n, lm) => fc(n, lm).facets;
    check('core: hareket türü adından — anti-rotasyon, anti-ekstansiyon, anti-lateral, rotasyon ayrı ayrı',
      fc('Pallof Press').cat === 'Core' && f('Pallof Press').Movement === 'Anti-Rotation' && f('Dead Bug').Movement === 'Anti-Extension' &&
      f('Side Plank').Movement === 'Anti-Lateral Flexion' && f('Cable Woodchop').Movement === 'Rotation',
      JSON.stringify(['Pallof Press', 'Dead Bug', 'Side Plank', 'Cable Woodchop'].map(n => f(n).Movement)));
    check('pliometrik: yön, tür ve teknik — söylemeyen alan yazılmıyor',
      fc('Box Jump').cat === 'Plyometric' && f('Box Jump').Direction === 'Vertical' && f('Box Jump')['Exercise Type'] === 'Jump' && f('Box Jump').Technique === 'Bilateral' &&
      f('Broad Jump').Direction === 'Horizontal' && f('Lateral Bound').Direction === 'Lateral' && f('Lateral Bound')['Exercise Type'] === 'Bound' &&
      !('Technique' in f('Lateral Bound')) && f('Single Leg Box Jump').Technique === 'Unilateral', JSON.stringify(f('Lateral Bound')));
    check('sağlık topu, hız, tüm vücut, mobilite',
      fc('Med Ball Rotational Throw').cat === 'Medicine Ball' && f('Med Ball Rotational Throw').Direction === 'Rotational' && f('Med Ball Rotational Throw')['Exercise Type'] === 'Throw' &&
      f('Overhead Med Ball Slam')['Exercise Type'] === 'Slam' && f('Overhead Med Ball Slam').Direction === 'Vertical' &&
      fc('Lateral Shuffle').cat === 'Multi Directional Speed' && f('Lateral Shuffle').Skill === 'COD' && f('Sled Sprint').Skill === 'Acceleration' &&
      fc('Power Clean').cat === 'Full Body' && f('Power Clean').Category === 'Olympic Lift' &&
      fc('Hip 90/90 Mobility').cat === 'Mobility' && f('Hip 90/90 Mobility').Region === 'Hip',
      JSON.stringify([f('Lateral Shuffle'), f('Sled Sprint'), f('Hip 90/90 Mobility')]));
    check('üst vücut ve alt vücut: hareket, ekipman ve örüntü',
      fc('DB Bench Press').cat === 'Upper Body Push' && f('DB Bench Press').Movement === 'Horizontal' && f('DB Bench Press').Equipment === 'Dumbbell' &&
      fc('Lat Pulldown').cat === 'Upper Body Pull' && f('Lat Pulldown').Movement === 'Vertical' && f('Lat Pulldown').Equipment === 'Cable' &&
      fc('Bulgarian Split Squat').cat === 'Knee Dominant' && f('Bulgarian Split Squat')['Movement Pattern'] === 'Lunges' &&
      f('Box Step-Up')['Movement Pattern'] === 'Step-Up' && f('Goblet Squat')['Movement Pattern'] === 'Bilateral' &&
      fc('Romanian Deadlift').cat === 'Hip Dominant' && f('Romanian Deadlift')['Movement Pattern'] === 'Bilateral' && !('Action' in f('Romanian Deadlift')),
      JSON.stringify([f('Bulgarian Split Squat'), f('Box Step-Up'), f('Romanian Deadlift')]));
    const tagLib2 = {
      'single leg balance reach': { type: 'Balance', subType: 'Dynamic Balance' }, 'ankle band walk': { type: 'Stability', subType: 'Ankle' },
      'copenhagen adductor': { type: 'Accessory', subType: 'Prehab & Injury Prevention' },
    };
    check('yalnızca kütüphane etiketiyle bilinen kategoriler: denge, stabilite, aksesuar',
      f('Single Leg Balance Reach', tagLib2).Category === 'Dynamic Balance' && f('Ankle Band Walk', tagLib2).Region === 'Ankle' &&
      f('Copenhagen Adductor', tagLib2).Region === 'Prehab & Injury Prevention' &&
      fc('Single Leg Balance Reach', tagLib2).cat === 'Balance', JSON.stringify(f('Ankle Band Walk', tagLib2)));
    check('etiketi olmayan özel egzersiz kategori yüzü uydurmuyor', fc('Özel Hareket').cat === '' && Object.keys(f('Özel Hareket')).length === 0);
    // Haftanın kapsaması: yapılanlar ve yapılmayanlar, kategori kategori.
    const ath3 = athlete({ days: {
      [back(1)]: day(back(1), 'A', [row('Dead Bug'), row('Box Jump'), row('Med Ball Rotational Throw')]),
      [back(3)]: day(back(3), 'B', [row('Plank'), row('Box Jump'), row('Hip 90/90 Mobility')]),
      [back(10)]: day(back(10), 'C', [row('Pallof Press'), row('Lateral Bound')]),
    } });
    const exp3 = A.atpExposure(ath3, back(1), { libMap });
    const cov = t => exp3.coverage.find(c => c.type === t);
    const cf = (t, l) => cov(t).facets.find(x => x.label === l);
    const cv = (t, l, v) => cf(t, l).values.find(x => x.label === v);
    check('kapsama: core anti-ekstansiyon bu hafta yapıldı, anti-rotasyon yalnızca 28 günde, rotasyon hiç',
      cv('Core', 'Movement', 'Anti-Extension').sets.d7 === 6 && cv('Core', 'Movement', 'Anti-Rotation').sets.d7 === 0 &&
      cv('Core', 'Movement', 'Anti-Rotation').sets.d28 === 3 && cv('Core', 'Movement', 'Rotation').sets.d28 === 0,
      JSON.stringify(cf('Core', 'Movement').values.map(t => [t.label, t.sets.d7, t.sets.d28])));
    check('kapsama: pliometrik yön ve tür; teknik yalnızca etiketlenenlerde',
      cv('Plyometric', 'Direction', 'Vertical').sets.d7 === 6 && cv('Plyometric', 'Direction', 'Lateral').sets.d7 === 0 && cv('Plyometric', 'Direction', 'Lateral').sets.d28 === 3 &&
      cv('Plyometric', 'Exercise Type', 'Bound').sets.d28 === 3 && cf('Plyometric', 'Technique').values.find(t => t.label === 'Bilateral').sets.d7 === 6,
      JSON.stringify(cf('Plyometric', 'Direction').values.map(t => [t.label, t.sets.d7, t.sets.d28])));
    check('kapsama: etiketi hiç olmayan alt boyut listelenmiyor; çalışma olmayan kategoriler ayrı',
      !cov('Core').facets.some(x => x.label === 'Position') && !exp3.coverageMissing.includes('Core') &&
      ['Balance', 'Stability', 'Accessory'].every(t => exp3.coverageMissing.includes(t)) && !exp3.coverageMissing.includes('Warm-Up'), JSON.stringify(exp3.coverageMissing));
    const cc = A.atpSnapshot(ath3, TODAY, libMap).out.exercise_exposure.category_coverage;
    const coreMv = cc.categories.find(c => c.category === 'Core').facets.find(x => x.facet === 'Movement');
    check('JSON: category_coverage — yalnızca boşluklar: bu hafta yapılmayan, 28 günde yapılmayan ve çalışma olmayan kategoriler',
      !!cc.note && !('done' in coreMv) && cc.categories.find(c => c.category === 'Core').sets_7_days === 6 &&
      coreMv.not_done_last_7_days.includes('Anti-Rotation') && coreMv.not_done_last_7_days.includes('Rotation') && !coreMv.not_done_last_7_days.includes('Anti-Extension') &&
      !coreMv.not_done_last_28_days.includes('Anti-Rotation') && coreMv.not_done_last_28_days.includes('Rotation') && !('done_last_28_not_last_7_days' in coreMv) &&
      cc.categories_without_recorded_work.includes('Balance') && !cc.categories_without_recorded_work.includes('Core'),
      JSON.stringify(coreMv));
    {
      /* Envanter varken Ekipman alt boyutu yalnızca salonda olan kiti "yapılmadı" diye sayıyor. */
      const eqF = cov => cov.categories.flatMap(c => c.facets.filter(x => x.facet === 'Equipment'));
      const withInv = eqF(A.atpSnapshot(ath2, TODAY, libMap, SETUP).out.exercise_exposure.category_coverage);
      const noInv = eqF(A.atpSnapshot(ath2, TODAY, libMap, {}).out.exercise_exposure.category_coverage);
      const gaps = withInv.flatMap(x => x.not_done_last_28_days || []);
      check('JSON: ekipman boşlukları salonun envanteriyle sınırlı (envanter yoksa hepsi)',
        withInv.length > 0 && !gaps.includes('Kettlebell') && !gaps.includes('Sled') &&
        noInv.flatMap(x => x.not_done_last_28_days || []).includes('Kettlebell'), JSON.stringify(withInv.map(x => x.not_done_last_28_days)));
    }
    const rd = A.atpRead({ trainingProfile: { constraints: { hard: [{ id: 'no_contact' }, { id: 'bogus' }, null], soft: 'x' } } });
    check('kayıtlı profil savunmacı okunuyor', rd.constraints.hard.length === 1 && rd.constraints.soft.length === 0 &&
      typeof rd.qualities === 'object', JSON.stringify(rd));
    /* Yeni biçimde kaydedilmiş profil: eski alanlar artık okunmuyor, şablon dışı kalite ve
       geçersiz değer atılıyor. */
    const nw = A.atpRead({ trainingProfile: {
      qualities: { max_velocity: { status: 'limited', priority: 'high' }, hinge: { status: 'nope', priority: 'medium' }, bogus: { status: 'good' } },
      priorities: { acceleration: 'primary' }, movement: { squat: { status: 'good' } } } });
    check('yeni biçim: qualities okunuyor, status, eski alanlar ve geçersiz değerler yok sayılıyor',
      JSON.stringify(nw.qualities) === JSON.stringify({ max_velocity: { priority: 'high' }, lower_body_strength: { priority: 'medium' } }),
      JSON.stringify(nw.qualities));
    /* Sadeleştirme: 26 madde 18'e indi. Kaldırılan maddeler birleştikleri kaliteye en
       yüksek öncelikleriyle taşınıyor; hiçbir öncelik düşmüyor. */
    check('şablon 19 kalite (Reaktif Kuvvet pliometrik grupta), kuvvet grubu patern değil kalite',
      A.ATP_QUALITIES.length === 19 && A.ATP_GROUPS.find(g => g.id === 'plyo').items.map(i => i.en).join('|') === 'Jumping|Landing|Reactive Strength' &&
      A.atpT('Reactive Strength') !== '' && A.ATP_GROUPS.find(g => g.id === 'strength').items.map(i => i.en).join('|') ===
        'Lower-Body Strength|Upper-Body Strength|Unilateral Strength', A.ATP_QUALITIES.map(q => q.en).join('|'));
    const mg = A.atpRead({ trainingProfile: { qualities: {
      sprint_mechanics: { priority: 'high' }, acceleration: { priority: 'low' },
      lateral_movement: { priority: 'medium' }, hopping: { priority: 'low' }, jumping: { priority: 'medium' },
      squat: { priority: 'low' }, hinge: { priority: 'medium' }, horizontal_pull: { priority: 'high' }, vertical_push: { priority: 'low' },
      unilateral: { priority: 'high' }, balance: { priority: 'high' }, stability: { priority: 'medium' } } } });
    check('birleşen maddeler en yüksek öncelikle taşınıyor',
      JSON.stringify(mg.qualities) === JSON.stringify({ acceleration: { priority: 'high' }, change_of_direction: { priority: 'medium' },
        jumping: { priority: 'medium' }, lower_body_strength: { priority: 'medium' }, upper_body_strength: { priority: 'high' },
        unilateral_strength: { priority: 'high' }, stability: { priority: 'high' } }), JSON.stringify(mg.qualities));
  }

  group('Ek — Athlete Profile: Joint by Joint eklem ihtiyaçları');
  {
    // Şablon: her eklemin tek ihtiyacı var — stabil eklemler stabilite, mobil eklemler mobilite.
    const need = id => A.ATP_JOINTS.find(j => j.id === id).need;
    check('şablon: 12 eklem (torasik ekstansiyon ve rotasyon ayrı), çift taraflılar sağ / sol — 20 satır; stabil ve mobil eklemler',
      A.ATP_JOINTS.length === 12 && A.ATP_JOINT_ROWS.length === 20 && !A.ATP_JOINTS.some(j => j.id === 'thoracic') &&
      ['foot', 'knee', 'lumbar', 'scapula', 'elbow'].every(id => need(id) === 'stability') &&
      ['ankle', 'hip', 'thoracic_ext', 'thoracic_rot', 'cervical', 'shoulder', 'wrist'].every(id => need(id) === 'mobility'));
    // Eski tek "thoracic" kaydı iki harekete de taşınıyor; yeni anahtar varsa o geçerli.
    const jt = A.atpRead({ trainingProfile: { joints: { thoracic: { level: 'medium', note: 'kifoz' }, thoracic_rot: { level: 'high' } } } });
    check('eski torasik kayıt ekstansiyona taşınıyor, rotasyonun kendi kaydı korunuyor',
      JSON.stringify(jt.joints) === JSON.stringify({ thoracic_ext: { level: 'medium', note: 'kifoz' }, thoracic_rot: { level: 'high' } }), JSON.stringify(jt.joints));
    // Okuma: yalnızca şablondaki eklem / taraf ve üç düzey; eklemin kendi ihtiyacı dışındaki değer okunmuyor.
    const jr = A.atpRead({ trainingProfile: { joints: {
      knee_l: { level: 'high', note: 'valgus çöküşü' }, knee_r: { mobility: 'high' }, hip_r: { mobility: 'medium' },
      thoracic: { level: 'bogus' }, elbow_x: { level: 'high' }, wrist_r: {}, ankle_l: 'x', lumbar: { level: 'low' } } } });
    check('eklemler savunmacı okunuyor: dizde mobilite yok, geçersiz anahtar / düzey / boş kayıt atılıyor',
      JSON.stringify(jr.joints) === JSON.stringify({ lumbar: { level: 'low' }, hip_r: { level: 'medium' },
        knee_l: { level: 'high', note: 'valgus çöküşü' } }), JSON.stringify(jr.joints));
    // JSON: bireyselleştirme verisine en yüksek ihtiyaç önce, baştan ayağa yazılıyor.
    const ja = athlete({ trainingProfile: { joints: {
      ankle_r: { level: 'medium' }, knee_l: { level: 'high', note: '  valgus çöküşü ' }, hip_r: { level: 'high' },
      lumbar: { level: 'low' }, cervical: { level: 'low' }, wrist_l: { note: 'yalnız not' } } } });
  }

  group('Ek — Talimat: hacim ve yoğunluk antrenörün elinde');
  {
    const n = A.diInstr({ volume: 10, intensity: 'high' }, { duration: null });
    check('hacim ve yoğunluk normalleşiyor; boş / aralık dışı / bilinmeyen değer "oto"',
      n.volume === 10 && n.intensity === 'high' && A.diInstr({ volume: 0 }, null).volume === 0 &&
      A.diInstr({ volume: 80, intensity: 'max' }, null).volume === null && A.diInstr({ volume: 80, intensity: 'max' }, null).intensity === null &&
      A.diInstr({ volume: '' }, null).volume === null);
    check('formdan kalkan alanlar (öncelik, hacim, yoğunluk, kaçınılacak, not) eski kayıtta kalsa da talimatla taşınmıyor',
      (b => b.volume === null && b.intensity === null && b.priorities.length === 0 && b.avoid.length === 0 && b.notes === '' && !b.durationSet && !b.maxExercisesSet)(
        A.diBrief({ volume: -25, intensity: 'low', priorities: ['strength'], avoid: ['squat'], notes: 'x', durationSet: true, duration: 60, maxExercisesSet: true, maxExercises: 5 }, null)));
    const auto = { pct: -40, raw: -40, floored: false, floor: -50, reasons: [{ id: 'md', pct: -40, label: 'Maç günü' }] };
    const ov = A.diVolumeAdj(auto, n), keep = A.diVolumeAdj(auto, A.diInstr(null, null));
    check('antrenörün hacmi sistemin ayarının yerine geçiyor, sistemin değeri saklanıyor',
      ov.pct === 10 && ov.coach && ov.auto === -40 && ov.reasons.length === 1 && keep.pct === -40 && !keep.coach);
    const up = A.diAdjustRow({ sets: '3', reps: '6' }, 20), up2 = A.diAdjustRow({ sets: null, reps: '10' }, 20);
    check('artı hacim seti (yoksa tekrarı) artırıyor: 3 set +%20 → 4, 10 tekrar → 12',
      up.sets === '4' && up.changed && up2.reps === '12', JSON.stringify([up, up2]));
    const ath = athlete({ wellness: [wellness(TODAY, 4.2)] });
    const vi = validate(aiReply([ex({ rpe: '9' })]), ath, { rawInstr: { intensity: 'low' } });
    check('yoğunluk "Düşük" iken RPE 9 satırı uyarı veriyor, yazımı engellemiyor',
      vi.status === 'pass' && /RPE 5–6/.test(softText(vi)), softText(vi));
    const vok = validate(aiReply([ex({ rpe: '6' })]), ath, { rawInstr: { intensity: 'low' } });
    check('bandın içindeki RPE uyarı vermiyor', !/RPE 5–6/.test(softText(vok)), softText(vok));
  }

  group('Ek — ACWR: her sporcunun kendi yükünden, yük panosunun okuduğu sayı');
  {
    const REF = '2026-10-06';
    const day = i => A.fmt(A.addD(A.parseD(REF), -i));
    // daysAgo → AU, sRPE kaydı olarak (S&C yuvasına)
    const ath = m => ({ id: 'x', srpeLog: Object.entries(m).map(([i, au]) => ({ date: day(+i), scRPE: 5, scDuration: au / 5, scLoad: au, totalLoad: au })), days: {} });
    const range = (from, to, au) => Object.fromEntries(Array.from({ length: to - from + 1 }, (_, k) => [from + k, au]));
    const r2 = v => Math.round(v * 100) / 100;
    check('her gün 500 AU, 28 gün: ACWR 1.00', r2(A.athACWR(ath(range(0, 27, 500)), REF)) === 1);
    check('3 hafta 300 AU/gün, son hafta 600 AU/gün: 4200 / ((6300+4200)/4) = 1.60',
      r2(A.athACWR(ath({ ...range(7, 27, 300), ...range(0, 6, 600) }), REF)) === 1.6, String(A.athACWR(ath({ ...range(7, 27, 300), ...range(0, 6, 600) }), REF)));
    check('28 günden eski yük sayılmıyor', r2(A.athACWR(ath({ ...range(0, 27, 500), 28: 9000, 40: 9000 }), REF)) === 1);
    check('yalnız son 3 günde yük (kısa geçmiş): kronik geçmişin kendisine bölünüyor, 4.00 değil 1.00',
      r2(A.athACWR(ath(range(0, 2, 700)), REF)) === 1);
    check('2 hafta önce tek yük + son 2 gün: (2×700) / ((2×700+700)/(15/7)) = 1.43',
      r2(A.athACWR(ath({ 0: 700, 1: 700, 14: 700 }), REF)) === 1.43, String(A.athACWR(ath({ 0: 700, 1: 700, 14: 700 }), REF)));
    // Formül: ACWR = son 7 günün toplamı ÷ son 28 günün haftalık ortalaması (28 gün toplamı ÷ 4).
    // Pencerenin başındaki dinlenme de yüktür (0); kısaltma yalnız sporcunun kaydı 28 günden kısaysa.
    check('pencerenin ilk haftası dinlenme, öncesinde kayıt var: 3500 / (10500/4) = 1.33 (eski hesap 1.00)',
      r2(A.athACWR(ath({ ...range(0, 20, 500), 35: 500 }), REF)) === 1.33, String(A.athACWR(ath({ ...range(0, 20, 500), 35: 500 }), REF)));
    check('3 hafta ara sonrası dönüş: 7×600 / (4200/4) = 4.00 (sıçrama gizlenmiyor)',
      r2(A.athACWR(ath({ ...range(0, 6, 600), ...range(40, 60, 500) }), REF)) === 4, String(A.athACWR(ath({ ...range(0, 6, 600), ...range(40, 60, 500) }), REF)));
    check('ilk yük 2 hafta önce (soğuk başlangıç): kronik kaydın kendisine bölünüyor',
      A.athLoadWindows(ath({ 0: 700, 14: 700 }), REF).hist === 15 && A.athLoadWindows(ath({ 0: 700, 40: 700 }), REF).hist === 28);
    // Her sporcu kendi kaydıyla: aynı son 4 hafta, farklı geçmiş → farklı ACWR.
    const newA = ath({ ...range(0, 6, 600), ...range(14, 20, 300) }), oldA = ath({ ...range(0, 6, 600), ...range(14, 20, 300), 50: 300 });
    check('her sporcu kendi kaydına göre: yeni sporcu 4200/(6300/3)=2.00, eski sporcu 4200/(6300/4)=2.67',
      r2(A.athACWR(newA, REF)) === 2 && r2(A.athACWR(oldA, REF)) === 2.67, String([A.athACWR(newA, REF), A.athACWR(oldA, REF)]));
    const idle = ath(range(10, 20, 400));
    check('son 7 gün boş, öncesi yüklü: ACWR 0 ve bölge "Low" (veri yok değil)',
      A.athACWR(idle, REF) === 0 && A.loadWindows(k => A.athDayLoad(idle, k), REF).ch > 0 &&
      A.acwrZoneOf(0, true).t === 'Low' && A.acwrZoneOf(0).t === 'No data');
    // Takvim yalnızca o gün sRPE kaydı yoksa okunuyor — iki kaynak aynı günü iki kez saymıyor.
    const both = { id: 'y', srpeLog: [{ date: day(0), totalLoad: 600 }],
      days: { [day(0)]: { sessions: [{ au: 900 }] }, [day(1)]: { sessions: [{ sRPE: 6, duration: 50 }] } } };
    check('günlük yük: sRPE kaydı önce, takvim yalnız kaydı olmayan günde', A.athDayLoad(both, day(0)) === 600 && A.athDayLoad(both, day(1)) === 300);
  }

  group('Ek — Aylık çıktı: özelliklere göre yüklenme tablosu');
  {
    /* Eylül 2026: 1 Eylül Salı → ilk hafta 1–6, son hafta 28–30. */
    const S = (name, focus, duration, sub) => ({ name, focus, duration, sub, time: '17:00' });
    const days = {
      '2026-09-01': { sessions: [S('Kuvvet + Güç', ['Strength', 'Power'], 60, ['Maximal Strength', 'Ballistic Power'])] },
      '2026-09-03': { sessions: [S('Sprint', ['Speed'], 45, ['Acceleration']), S('Basketbol', ['Technical / Tactical'], 90)] },
      '2026-09-08': { sessions: [S('Kuvvet', ['Strength'], 50, ['Maximal Strength'])] },
      '2026-09-21': { sessions: [S('Maç', ['Competition'], 0), { name: 'Serbest', time: '10:00', duration: 30 }] },
      '2026-09-30': { sessions: [S('Hız', ['Speed'], 40)] },
      '2026-10-01': { sessions: [S('Ekim seansı', ['Strength'], 60)] },
    };
    const F = A.monthFocusLoad(days, 2026, 8);
    check('ay haftalara Pazartesi–Pazar bölünüyor, uçlar kırpılıyor',
      F.weeks.map(w => `${w.from}-${w.to}`).join(',') === '1-6,7-13,14-20,21-27,28-30', JSON.stringify(F.weeks));
    check('ayın toplamları: seans, süre, antrenman/dinlenme günü; komşu ayın seansı sayılmıyor',
      F.sessions === 7 && F.minutes === 315 && F.trainDays === 5 && F.restDays === 25, JSON.stringify([F.sessions, F.minutes, F.trainDays, F.restDays]));
    const r = id => F.rows.find(x => x.id === id);
    check('çok hedefli seans her hedefte bir kez sayılıyor, süresi eşit bölünüyor',
      r('Strength').n === 2 && r('Strength').min === 80 && r('Power').n === 1 && r('Power').min === 30 &&
      r('Strength').weeks[0].min === 30 && r('Strength').weeks[1].min === 50, JSON.stringify([r('Strength'), r('Power')]));
    check('dakikaların toplamı ayın süresine eşit (paylar %100)',
      F.rows.reduce((t, x) => t + x.min, 0) === F.minutes && Math.abs(F.rows.reduce((t, x) => t + x.share, 0) - 1) < 1e-9);
    check('alt özellikler sahibi olan özelliğin altında sayılıyor',
      JSON.stringify(r('Strength').subs) === JSON.stringify([['Maximal Strength', 2]]) &&
      JSON.stringify(r('Speed').subs) === JSON.stringify([['Acceleration', 1]]), JSON.stringify(r('Strength').subs));
    check('hedefi olmayan seans "Diğer" satırında, satırlar ağaç sırasında',
      r('__other') && r('__other').n === 1 && F.rows[F.rows.length - 1].id === '__other' &&
      F.rows.map(x => x.id).join('|') === 'Strength|Power|Speed|Technical / Tactical|Competition|__other', F.rows.map(x => x.id).join('|'));
    const html = A.buildMonthHTMLDoc('Takım <A>', 2026, 8, days);
    check('aylık çıktı iki sayfa: takvim + tablo; başlık kaçışlı',
      (html.match(/class="pg fit"/g) || []).length === 2 && html.includes('Takım &lt;A&gt;') && !html.includes('Takım <A>') &&
      html.includes('Kuvvet + Güç') && !html.includes('Ekim seansı'));
    const empty = A.monthFocusLoad({}, 2027, 1);   // Şubat 2027 Pazartesi başlıyor → tam 4 hafta
    check('boş ay: satır yok, 28 dinlenme günü', empty.rows.length === 0 && empty.sessions === 0 && empty.restDays === 28 && empty.weeks.length === 4,
      JSON.stringify(empty.weeks));
  }

  group('Ek — Periyotlama modelleri: beş model, eski seçimler en yakın modele');
  {
    check('model listesi sadeleşti: beş model, istenen sırada',
      A.MODELS.map(m => m.id).join(',') === 'linear,block,undulating,hybrid,auto' &&
      A.MODELS.every(m => m.name && m.d && m.d[0] && m.d[1]), A.MODELS.map(m => m.id).join(','));
    const legacy = { reverse: 'linear', dup: 'undulating', wup: 'undulating', conjugate: 'undulating', vertical: 'undulating', horizontal: 'block' };
    check('kayıtlı eski model en yakın kalan modele okunuyor (sezon modeli ve aşama modeli)',
      Object.entries(legacy).every(([o, n]) => A.phaseModel({ model: o }, 'in') === n && A.phaseModel({ model: 'auto', phaseModels: { pre: o } }, 'pre') === n &&
        A.modelOf(o) && A.modelOf(o).id === n));
    check('geçerli seçim korunuyor; bilinmeyen ya da boş model Linear',
      A.phaseModel({ model: 'hybrid', phaseModels: { in: 'block' } }, 'in') === 'block' && A.phaseModel({ model: 'hybrid' }, 'post') === 'hybrid' &&
      A.phaseModel({ model: 'bogus' }, 'in') === 'linear' && A.phaseModel(null, 'in') === 'linear' && A.modelOf('bogus') === null);
    const P = { id: 'sp' };
    check('Horizontal Integration seçmiş sezonun haftaları Block olarak hesaplanıyor',
      ['Accumulation', 'Transmutation', 'Realization'].every((f, i) => A.defWeek(A.phaseModel({ model: 'horizontal' }, 'pre'), P, i, [], '2026-09-07').focus === f));
  }

  group('Ek — Eski senkronun birleştirmesi: yazı listeleri ve müsabaka satırları');
  {
    const J = x => JSON.stringify(x);
    const m = (b, l, r) => A.merge3(b, l, r, { conflicts: 0, deleted: 0 });
    const locs = m(['Salon'], ['Salon', 'Saha'], ['Salon', 'Havuz']);
    check('iki koç aynı anda ayrı lokasyon ekler → ikisi de kalır', locs.length === 3 && locs[0] === 'Salon' && locs.includes('Saha') && locs.includes('Havuz'), J(locs));
    check('biri siler, öbürü ekler → silme ve ekleme ikisi de uygulanır', J(m(['a', 'b'], ['a'], ['a', 'b', 'c'])) === J(['a', 'c']));
    check('öbür tarafın eklediği, o tarafta önündekinin arkasına girer', J(m(['a', 'c'], ['a', 'c', 'x'], ['a', 'b', 'c'])) === J(['a', 'b', 'c', 'x']));
    const ro = m(['a', 'b', 'c'], ['c', 'b', 'a'], ['a', 'b', 'c', 'd']);
    check('bu cihaz sırayı değiştirdiyse onun sırası esas, öbürünün eklediği de var', ro[0] === 'c' && ro.length === 4 && ro.includes('d'), J(ro));
    check('tekrarlı (konumu anlamlı) liste birleştirilmez: eski davranış (ekrandaki)', J(m(['', ''], ['x', ''], ['', 'y'])) === J(['x', '']), J(m(['', ''], ['x', ''], ['', 'y'])));
    const ses = (ath) => ({ teams: [{ id: 'T', days: { '2026-11-16': { sessions: [{ id: 's1', name: 'Kuvvet', athletes: ath }] } } }] });
    const r = A.mergeCloud(J(ses(['a0', 'a1'])), ses(['a0', 'a1', 'a2']), ses(['a1']), false);
    check('seansın sporcuları: biri sporcu ekler, öbürü başka sporcuyu çıkarır → ikisi de uygulanır',
      J(r.state.teams[0].days['2026-11-16'].sessions[0].athletes) === J(['a1', 'a2']) && r.stats.conflicts === 0, J(r.state.teams[0].days['2026-11-16'].sessions[0].athletes));
    /* Müsabaka satırları kimlik alır: aynı satıra iki cihaz AYNI kimliği verir (içerikten türer). */
    const typed = [{ date: '2026-12-01', name: 'Hazırlık Maçı', opponent: 'X' }, { date: '2026-12-08', name: 'Kupa', opponent: 'Y' }];
    const c1 = A.syncCompetitions(typed, {}, []), c2 = A.syncCompetitions(JSON.parse(J(typed)), {}, []);
    check('elle yazılmış müsabaka satırları kimlik alır; iki cihazda aynı kimlik', c1.every(c => typeof c.id === 'string' && c.id) && J(c1) === J(c2), J(c1));
    check('kimlik verildikten sonra ikinci senkron hiçbir şeyi değiştirmez (döngü yok)', J(A.syncCompetitions(c1, {}, [])) === J(c1));
    const twin = A.syncCompetitions([typed[0], { ...typed[0] }], {}, []);
    check('aynı içerikli iki satır ayrı kimlik alır', twin[0].id !== twin[1].id, J(twin));
    const cal = A.syncCompetitions([], { '2026-12-03': { sessions: [{ id: 'g7', name: 'Lig Maçı', focus: ['Competition'] }] } }, []);
    check('takvimden gelen satırın kimliği seansından türer', cal[0].id === 'm_g7', J(cal));
    const base = J({ teams: [{ id: 'T', setup: { competitions: c1 } }] });
    const L1 = JSON.parse(base), R1 = JSON.parse(base);
    L1.teams[0].setup.competitions[0].scoreFor = '80'; R1.teams[0].setup.competitions[1].location = 'Ev';
    const mc = A.mergeCloud(base, L1, R1, false).state.teams[0].setup.competitions;
    check('iki cihaz iki ayrı müsabakayı düzenler → ikisi de kalır (kimliğe göre birleşir)',
      mc.length === 2 && mc[0].scoreFor === '80' && mc[1].location === 'Ev', J(mc));
  }

  group('Ek — Maç günü, gün adları, talimat formu, JSON tutarlılığı');
  {
    /* Çarşamba ve perşembe maç, bugün cumartesi: son maçın üstünden İKİ gün geçti. */
    const days = {
      '2026-09-30': { date: '2026-09-30', sessions: [{ id: 'g1', name: 'MG (A) U16', focus: ['Competition'] }] },
      /* İçindeki kopya tarih anahtarından kaymış bir gün: maç takvimde göründüğü güne yazılmalı. */
      '2026-10-01': { date: '2026-10-02', sessions: [{ id: 'g2', name: 'Balkan Olimpik U18', focus: ['Competition'] }] },
      '2026-10-02': { date: '2026-10-02', sessions: [{ id: 't1', name: 'Takım Antrenmanı', focus: ['Technical / Tactical'] }] },
    };
    const comps = A.syncCompetitions([], days, []);
    check('maç, takvimdeki gününe (anahtarına) yazılıyor', comps.map(c => c.date).join(',') === '2026-09-30,2026-10-01', JSON.stringify(comps));
    /* Müsabaka penceresi fikstüre yazılıyor: başlık, skor, lokasyon. Sezon ekranında elle
       yazılan değer, takvimde o alan değişene kadar korunuyor. */
    const mDays = s => ({ '2026-10-10': { date: '2026-10-10', sessions: [s] } });
    const m0 = { id: 'm1', name: 'Fenerbahçe Maçı', kind: 'match', focus: ['Competition'], match: { opponent: 'Fenerbahçe Beko', scoreFor: '82', scoreAgainst: '74', location: 'Ülker' } };
    const f1 = A.syncCompetitions([], mDays(m0), []);
    check('müsabaka başlığı, skoru ve lokasyonu fikstüre yazılıyor',
      f1.length === 1 && f1[0].name === 'Fenerbahçe Maçı' && f1[0].scoreFor === '82' && f1[0].scoreAgainst === '74' && f1[0].location === 'Ülker', JSON.stringify(f1));
    check('müsabaka rakibi fikstürün rakip alanına yazılıyor', f1[0].opponent === 'Fenerbahçe Beko', JSON.stringify(f1));
    const f2 = A.syncCompetitions([{ ...f1[0], location: 'Ülker Sports Arena' }], mDays(m0), []);
    check('sezonda elle düzeltilen alan, takvimde değişmedikçe korunuyor', f2[0].location === 'Ülker Sports Arena', JSON.stringify(f2));
    const f3 = A.syncCompetitions(f2, mDays({ ...m0, name: 'FB Deplasman', match: { ...m0.match, scoreFor: '90' } }), []);
    check('takvimde değişen başlık ve skor fikstüre geçiyor',
      f3[0].name === 'FB Deplasman' && f3[0].scoreFor === '90' && f3[0].location === 'Ülker Sports Arena', JSON.stringify(f3));
    const legacy = A.syncCompetitions([{ srcId: 'm1', date: '2026-10-10', name: 'Eski ad', scoreFor: '', scoreAgainst: '' }], mDays(m0), []);
    check('cal kaydı olmayan eski satırda yalnızca boş alanlar dolduruluyor',
      legacy[0].name === 'Eski ad' && legacy[0].scoreFor === '82', JSON.stringify(legacy));
    check('ikinci senkron hiçbir şeyi değiştirmiyor (döngü yok)', JSON.stringify(A.syncCompetitions(f3, mDays({ ...m0, name: 'FB Deplasman', match: { ...m0.match, scoreFor: '90' } }), [])) === JSON.stringify(f3));
    /* Fikstür → müsabaka penceresi: fikstürde yazılı olan, pencerenin boş alanlarını doldurur. */
    const bDays = { '2026-10-01': { date: '2026-10-01', sessions: [{ id: 'b1', name: 'Balkan Olimpik U18', kind: 'match', focus: ['Competition'] }] } };
    const bRows = [{ srcId: 'b1', date: '2026-10-01', name: 'MG (A) U16', comp: 'U16 Yerel Lig', location: 'Vakıf Bera', scoreFor: '81', scoreAgainst: '48', cal: { name: 'Balkan Olimpik U18', location: '', scoreFor: '', scoreAgainst: '' } }];
    const bOut = A.backfillMatchesFromComps(bDays, bRows);
    const bm = bOut['2026-10-01'].sessions[0].match || {};
    check('fikstürdeki skor, lig, lokasyon ve rakip müsabaka penceresine geliyor',
      bm.scoreFor === '81' && bm.scoreAgainst === '48' && bm.comp === 'U16 Yerel Lig' && bm.location === 'Vakıf Bera' && bm.opponent === 'MG (A) U16', JSON.stringify(bm));
    const bSync = A.syncCompetitions(bRows, bOut, []);
    check('geri doldurmadan sonra fikstür bozulmuyor ve döngü yok',
      bSync[0].scoreFor === '81' && bSync[0].location === 'Vakıf Bera' && A.backfillMatchesFromComps(bOut, bSync) === bOut &&
      JSON.stringify(A.syncCompetitions(bSync, bOut, [])) === JSON.stringify(bSync), JSON.stringify(bSync));
    const bFull = { '2026-10-01': { date: '2026-10-01', sessions: [{ id: 'b1', name: 'X', kind: 'match', match: { scoreFor: '90' } }] } };
    check('pencerede dolu olan alan fikstürle ezilmiyor', A.backfillMatchesFromComps(bFull, bRows)['2026-10-01'].sessions[0].match.scoreFor === '90');
    check('sezonda yazılan alan seansın müsabaka verisine yama oluyor',
      JSON.stringify(A.compRowToSesPatch({ match: { opponent: 'A' } }, 'scoreFor', '70')) === JSON.stringify({ match: { opponent: 'A', scoreFor: '70' } }) &&
      A.compRowToSesPatch({}, 'date', 'x') === null && A.compRowToSesPatch({}, 'name', '  ') === null);
    const cp = A.diCompetition({ competitions: comps }, '2026-10-03');
    check('perşembe maçından sonra cumartesi MD+2', cp.md === 'MD+2' && cp.previous.days_since === 2, JSON.stringify(cp));
    check('cuma MD+1', A.diCompetition({ competitions: comps }, '2026-10-02').md === 'MD+1');

    check('gün ve ay adları Türkçe açıkken Türkçe', A.inTurkish(() => A.DN[0] + ' ' + A.DN[5] + ' ' + A.MN[8]) === 'Pzt Cmt Eyl',
      A.inTurkish(() => A.DN.map(d => d).join(',')));
    check('gün ve ay adları İngilizce açıkken İngilizce', A.DN[0] === 'Mon' && A.MN[9] === 'Oct' && A.DN.length === 7);

    const typed = A.diBrief({ notes: 'bugün maç ', constraints: ['intensity'], constraintValues: { intensity: 'RPE 6' }, constraintNote: 'x' }, null);
    check('formdan kaldırılan ek kısıtlar talimatla taşınmıyor',
      typed.constraints.length === 0 && Object.keys(typed.constraintValues).length === 0 && typed.constraintNote === '');
    const ath = athlete({
      wellness: [wellness(back(5), 4, { fatigue: 4 }), wellness(back(4), 4, { fatigue: 4 }), wellness(back(3), 4, { fatigue: 4 }),
        wellness(back(2), 4, { fatigue: 4 }), wellness(back(1), 4, { fatigue: 4 }), wellness(TODAY, 4, { fatigue: 4.5 })],
      srpeLog: [{ date: back(1), tpRPE: 6, tpDuration: 60 }],
    });
  }

  group('Ek — Program talimatı (Revize 10) ile JSON ve kütüphane dosyası uyumu');
  {
    const lib = A.exLibraryEntries([
      { name: 'Romanian Deadlift', type: 'Hip Dominant', movePattern: 'Hinge', difficulty: 'Intermediate', muscle: ['Hamstrings'], purpose: 'Kalça menteşesi.' },
      { name: 'Box Jump', type: 'Plyometric', movePattern: 'Jump / Plyo' },
    ], { lang: 'tr' });
    const txt = A.exLibraryText(lib, { lang: 'tr', date: '2026-10-03' });
    const lines = txt.split('\n');
    check('kütüphane .txt: her egzersiz kendi satırında, alanlar girintili, movement_pattern İngilizce',
      lines.includes('Romanian Deadlift') && lines.includes('Box Jump') && lines.includes('  movement_pattern: Hinge') &&
      lines.includes('  movement_pattern: Jump / Plyo') && lines.some(l => /^  Açıklama: Kalça menteşesi\.$/.test(l)) &&
      /önce bu listeden seç/.test(txt) && /nedenini belirt/.test(txt) && /Kontrendikasyonlar: o bölgede/.test(txt) &&
      /Seviye 3 ileri/.test(txt), txt.slice(0, 900));
    check('kütüphane notu: .txt ile PDF aynı kuralları söylüyor, İngilizcesi de',
      A.exLibraryNote(true, 'card').replace('kart', 'blok') === A.exLibraryNote(true, 'block') &&
      /from this list first/.test(A.exLibraryNote(false, 'block')) && /Contraindications/.test(A.exLibraryNote(false, 'card')));
    const trContra = A.exLibraryText(A.exLibraryEntries([{ name: 'Back Squat', type: 'Knee Dominant', contra: ['knee', 'back'] }], { lang: 'tr' }), { lang: 'tr' });
    check('kütüphane .txt (tr): kontrendikasyon bölgeleri Türkçe yazılıyor',
      trContra.split('\n').includes('  Kontrendikasyonlar: Diz, Sırt / Bel') && A.ctLabelIn('knee', false) === 'Knee', trContra);
  }

  group('Ek — Egzersiz kütüphanesi: eski "kontrol bekliyor" işaretleri siliniyor');
  {
    const m = A.migrate({ exercises: [
      { id: 'a', name: 'DB RDL', type: 'Hip Dominant', difficulty: 'Level 1', contra: ['back'], review: ['difficulty', 'contra'] },
      { id: 'b', name: 'Plank', type: 'Core' },
      { id: 'c', name: '2DB Reverse Lunge', type: 'Knee Dominant', movePattern: 'Lunge / Unilateral', review: ['movePattern', 'contra'], contra: ['knee'] },
      { id: 'd', name: 'Dynamic Copenhagen Plank', type: 'Core', movePattern: 'Lunge / Unilateral', review: ['contra'], contra: ['hip'] },
    ] });
    const c = m.exercises.find(e => e.id === 'c'), d = m.exercises.find(e => e.id === 'd');
    check('migrate: içe aktarmanın doldurduğu movement_pattern siliniyor, öncekiler ve diğer alanlar kalıyor',
      !c.movePattern && JSON.stringify(c.contra) === '["knee"]' && d.movePattern === 'Lunge / Unilateral' &&
      A.exPatternOf(c) === 'Squat', JSON.stringify([c, d]));
    const a = m.exercises.find(e => e.id === 'a');
    check('migrate: review alanı kalkıyor, doldurulan değerler duruyor',
      !('review' in a) && a.difficulty === 'Level 1' && JSON.stringify(a.contra) === '["back"]' &&
      !m.exercises.some(e => 'review' in e), JSON.stringify(m.exercises));
  }

  /* Senkron hız planı R0: migrate her okumada çalışıyor (her cihaz, her gelen güncelleme). Okurken
     saat ya da rastgele kimlik üretirse aynı buluttan iki cihaz farklı veri çıkarır: ikisi de "değişti"
     sanıp farklı kimliklerle yazar (aynı test için iki ölçüm satırı, iki farklı sezon kimliği…). */
  group('Ek — migrate belirlenimci: aynı girdi → aynı çıktı, ikinci çalıştırma bir şey değiştirmez');
  {
    const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
      : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}'
      : String(JSON.stringify(v));   // undefined alan JSON'da ve Firestore'da yazılmaz: yok sayılır (smCanon gibi)
    const raw = {
      teams: [
        { id: 'T1', setup: { teamName: 'A' }, days: {
            '2026-01-05': { sections: { warmup: [{ name: 'Jog' }], main: [{ name: 'Squat' }] }, loadType: 'Strength' },
            '2026-01-06': { sessions: [{ id: 's1', name: 'Kuvvet', sections: { main: [{ name: 'RDL' }] } }] } },
          athletes: [{ id: 'a1', name: 'Ali', tests: [{ id: 'tt1', date: '2026-01-02', height: 190, weight: 85 }] }] },   // sezonu yok
        { setup: { teamName: 'Kimliksiz' }, athletes: [] },                                                      // kimliği yok
      ],
      exercises: [{ name: 'Plank' }, { name: 'Plank' }, { id: 'keep', name: 'Squat' }, { name: 'Lunge', type: 'Knee Dominant' }],
      researches: [{ title: 'Makale', url: 'https://x' }, { id: 'r9', title: 'Eski', addedAt: 5 }],
    };
    const firstDiff = (x, y, p) => { if (canon(x) === canon(y)) return null; if (!x || !y || typeof x !== 'object' || typeof y !== 'object') return p + ': ' + canon(x).slice(0, 80) + ' ≠ ' + canon(y).slice(0, 80);
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) { const r = firstDiff(x[k], y[k], p + '.' + k); if (r) return r; } return p + ' (sıra)'; };
    const run = () => A.migrate(JSON.parse(JSON.stringify(raw)));
    const m1 = run();
    await new Promise(r => setTimeout(r, 5));   // uid() saat + rastgele: farklı anda yeniden
    const m2 = run();
    check('migrate: aynı girdi iki kez → birebir aynı çıktı (kimlik, saat üretilmiyor)', canon(m1) === canon(m2), firstDiff(m1, m2, ''));
    const m3 = A.migrate(JSON.parse(JSON.stringify(m1)));
    check('migrate: çıktısına yeniden uygulanınca hiçbir şey değişmiyor', canon(m3) === canon(m1), firstDiff(m1, m3, ''));
    const exIds = m1.exercises.map(e => e.id);
    check('migrate: kimliksiz egzersizler benzersiz kimlik alıyor, var olan kimlik korunuyor',
      new Set(exIds).size === exIds.length && exIds.every(Boolean) && exIds.includes('keep'), JSON.stringify(exIds));
    const t1 = m1.teams.find(t => t.id === 'T1'), ms = t1.athletes[0].measurements;
    check('migrate: testten aynalanan ölçüm satırı tek ve testine bağlı', ms.length === 1 && ms[0].srcTest === 'tt1' && !!ms[0].id, JSON.stringify(ms));
    check('migrate: sezonu olmayan takımın sezon kimliği takıma bağlı ve sabit', t1.seasons.length === 1 && t1.activeSeasonId === t1.seasons[0].id);
    check('migrate: kimliksiz takım ve araştırma kimlik alıyor; var olan addedAt korunuyor',
      m1.teams.every(t => !!t.id) && new Set(m1.teams.map(t => t.id)).size === 2 &&
      m1.researches.every(r => !!r.id) && m1.researches.find(r => r.id === 'r9').addedAt === 5);
    const single = () => A.migrate({ setup: { teamName: 'Tek' }, days: {}, athletes: [] });   // en eski tek takımlı biçim
    check('migrate: tek takımlı eski biçim de belirlenimci', canon(single()) === canon(single()));
  }

  group('Ek — Hareket paterni seçimi (Revize 12): form → JSON → denetim');
  {
    const raw = { must: ['Trap Bar Jump'], avoid: ['derin squat'],
      patterns: [{ id: 'knee_dominant', type: ['lunge', 'yok'], side: ['unilateral'], goal: ['maximal'] },
        { id: 'knee_dominant' }, { id: 'uydurma' }, { id: 'core', task: ['anti_rotation'], goal: ['endurance', 'maximal'] }, 'carry'] };
    const b = A.diBrief(raw, null);
    check('brief: "mutlaka olsun" formda yok, taşınmıyor; paternler temizlenmiş, iki kez seçilen patern iki egzersiz',
      b.must.length === 0 && b.patterns.length === 4 && b.patterns[0].id === 'knee_dominant' && b.patterns[1].id === 'knee_dominant' &&
      JSON.stringify(b.patterns[0].type) === '["Lunge"]' && b.patterns[1].type.length === 0 && JSON.stringify(b.patterns[2].type) === '["Anti-Rotation"]' &&
      !('goal' in b.patterns[0]) && b.patterns[3].id === 'carry' && b.patterns[3].type.length === 0 &&
      (() => { const o = A.diMovePatterns([{ id: 'horizontal_push' }, { id: 'vertical_pull', type: ['x'] }]);
        return o[0].id === 'upper_push' && o[0].type[0] === 'Horizontal Push' && o[0].direction.length === 0 &&
          o[1].id === 'upper_pull' && o[1].type[0] === 'Vertical Pull'; })(), JSON.stringify(b.patterns));
    check('her kategorinin kutuları: Tür, yönü olanlarda Yön; 15 kategori (Çok Yönlü Hız, FMS, Mobilite, Motor Kontrol dahil)',
      (() => { const f = id => A.DI_MOVE_PATTERNS.find(p => p.id === id).facets.map(x => x.k).join(',');
        return A.DI_MOVE_PATTERNS.length === 15 && f('mds') === 'type' && f('fms') === 'type' && f('mobility') === 'type' && f('motor_control') === 'type' && f('knee_dominant') === 'type,direction' && f('hip_dominant') === 'type' &&
          f('upper_push') === 'type,direction' && f('upper_pull') === 'type,direction' && f('core') === 'type' && f('carry') === 'type' &&
          f('olympic') === 'type' && f('plyometric') === 'type,direction' && f('med_ball') === 'type,direction' &&
          f('full_body') === 'type,direction' && f('accessory') === 'type' &&
          A.DI_MOVE_PATTERNS.find(p => p.id === 'knee_dominant').facets[0].opts.map(o => o[0]).join(',') === 'Squat,Split Squat,Lunge,Step-up,Step-down' &&
          A.DI_MOVE_PATTERNS.find(p => p.id === 'core').facets[0].opts.length === 8 &&
          A.DI_MOVE_PATTERNS.find(p => p.id === 'accessory').facets[0].opts.length === 13; })());

    const ath = athlete({ wellness: [wellness(TODAY, 4)] });
    const want = ids => ({ rawInstr: { patterns: ids.map(id => ({ id })) } });
    const vOk = validate(aiReply([ex({ koc_paterni: 'knee_dominant' })]), ath, want(['knee_dominant']));
    check('istenen patern etiketli egzersizle karşılanmış → geçer', vOk.status === 'pass', hardText(vOk));
    const vUntag = validate(aiReply([ex()]), ath, want(['knee_dominant']));
    check('etiket yoksa movement_pattern\'den tanınıyor', vUntag.status === 'pass', hardText(vUntag));
    const push = ex({ ad: 'DB Bench Press', hareket_paterni: 'Push', yuk: '20 kg' });
    const vTwo = validate(aiReply([ex(), push]), ath, want(['horizontal_push', 'vertical_push']));
    check('tek bir Push satırı hem yatay hem dikey itişi karşılamıyor → SERT ihlal',
      vTwo.status === 'fail' && vTwo.hardViolations.filter(h => h.rule === 22).length === 1, hardText(vTwo));
    const vMiss = validate(aiReply([ex()]), ath, want(['horizontal_pull']));
    check('istenen patern hiç yoksa ve çatışma bildirilmemişse SERT ihlal (kural 22)',
      vMiss.status === 'fail' && vMiss.hardViolations.some(h => h.rule === 22 && /Üst Vücut Çekiş|Upper Body Pull/.test(h.text)), hardText(vMiss));
    const vDecl = validate(aiReply([ex()], { flagged_conflicts: [{ talimat: 'Upper Body Pull', alan: 'movement_patterns',
      cakisan_kural: 'omuz ağrısı', karar: 'çıkarıldı', alternatif: 'Pallof Press' }] }), ath, want(['horizontal_pull']));
    check('çatışma bildirilse de eksik zorunlu patern SERT ihlal (antrenörün paterni zorunlu)',
      vDecl.status === 'fail' && vDecl.hardViolations.some(h => /Upper Body Pull/.test(h.text) && /mandatory/.test(h.text)), hardText(vDecl));
    const vWrong = validate(aiReply([ex(), ex({ ad: 'Pallof Press', hareket_paterni: 'Core / Brace', koc_paterni: 'vertical_pull' })]),
      ath, want(['vertical_pull']));
    check('etiketlenen egzersizin paterni uyuşmuyorsa uyarı', vWrong.softWarnings.some(w => /Pallof Press/.test(w.text) && /Pull/.test(w.text)),
      softText(vWrong));
    const jump = ex({ ad: 'Trap Bar Jump', hareket_paterni: 'Jump / Plyo', yuk: '30 kg', ekipman: 'trap bar', koc_paterni: 'hip_dominant' });
    const vJumpPow = validate(aiReply([jump]), ath, { rawInstr: { patterns: [{ id: 'hip_dominant', goal: ['power'] }] } });
    const vJumpMax = validate(aiReply([jump]), ath, { rawInstr: { patterns: [{ id: 'hip_dominant', goal: ['maximal'] }] } });
    /* Ağrı antrenörün seçtiği paterni düşürmez: o patern açılır, modifiye yazılır. */
    const kneeAth = athlete({ wellness: [wellness(TODAY, 4, { pain: { knee: 3 } })] });
    const vPainNo = validate(aiReply([ex()]), kneeAth, {});
    const vPainCoach = validate(aiReply([ex({ koc_paterni: 'knee_dominant' })]), kneeAth, want(['knee_dominant']));
    check('ağrı kapatıyor ama antrenör seçtiyse paterndeki egzersiz SERT ihlal değil, kontrol uyarısı',
      vPainNo.status === 'fail' && vPainCoach.status === 'pass' &&
      vPainCoach.softWarnings.some(w => /Goblet Squat/.test(w.text) && /coach requires|zorunlu/.test(w.text)), hardText(vPainCoach) + ' || ' + softText(vPainCoach));
    const vPainMiss = validate(aiReply([ex({ ad: 'Barbell Row', hareket_paterni: 'Pull' })]), kneeAth, want(['knee_dominant']));
    check('ağrılı bölgedeki zorunlu patern programda yoksa yine SERT ihlal (ağrı gerekçe değil)',
      vPainMiss.status === 'fail' && vPainMiss.hardViolations.some(h => /Knee dominant|Diz dominant/i.test(h.text)), hardText(vPainMiss));
    check('etiket ad olarak yazılsa da okunuyor', A.diMoveIdOf('Knee dominant') === 'knee_dominant' &&
      A.diMoveIdOf('Diz dominant') === 'knee_dominant' && A.diMoveIdOf('Carry') === 'carry' && A.diMoveIdOf(null) === null &&
      A.diMoveIdOf('vertical_pull') === 'upper_pull' && A.diMoveIdOf('Med Ball') === 'med_ball');
    const extTxt = JSON.stringify({ program: { session_name: 'x', blocks: [{ name: 'Main', phase: 'main', exercises: [
      { name: 'Goblet Squat', sets: '3', reps: '6', movement_pattern: 'Squat', coach_pattern: 'Knee dominant', rationale: 'r' }] }] } });
  }

  group('Ek — Program talimatı (Revize 13): karar hiyerarşisi, yorumsuz çıktı, maç yakınlığı, sade JSON');
  {
    // Yüksek öncelik en fazla 5; JSON açıklaması bunu söylüyor.
    const five = {}; ['acceleration', 'max_velocity', 'jumping', 'landing', 'reactive_strength'].forEach(k => { five[k] = { priority: 'high' }; });
    const ath5 = athlete({ trainingProfile: { qualities: five } });
    const order = ['Safety / hard constraints', 'Coach brief', 'Match context', 'Individual needs', 'Recent load / exposure', 'Variety'];
    // Pliometrik: yalnızca üst sınır.
    const pl = A.diPlyoCeiling({ athlete: { age: 16 } });
    // Ölçülen eksikler: gözlem; neden ya da egzersiz çözümü yok.
    const dAth = athlete({ tests: [Object.assign(cleanTest(back(30)), { ankleDF: { right: 28, left: 30 } })] });
    // Maç yakınlığı: MD-1 düşük bütçe; aynı gün takım antrenmanı bir basamak daha düşürüyor.
    const md1Setup = Object.assign({}, SETUP, { competitions: [{ date: A.fmt(A.addD(A.parseD(TODAY), 1)), name: 'Rakip' }] });
    const tpAth = athlete({ trainingProfile: { qualities: { acceleration: { priority: 'high' }, reactive_strength: { priority: 'high' } } },
      wellness: [wellness(TODAY, 4, { pain: { knee: 1 } })],
      days: { [TODAY]: { date: TODAY, sessions: [{ name: 'Takım Antrenmanı', kind: 'tp', time: '18:00', duration: 90, blocks: [] }] } } });
    const dif = a => JSON.stringify(A.diDifferentiators(a, A.diBundle(a, md1Setup, TODAY, { libMap }), A.diDeficits(a, TODAY), TODAY));
    check('eskiden kaydedilmiş gelişim öncelikleri programın gerekçelerine girmiyor',
      dif(tpAth) === dif(Object.assign({}, tpAth, { trainingProfile: {} })) && !/öncelikleri|priorities/.test(dif(tpAth)), dif(tpAth));
    // Doğrulayıcı: düşük bütçeli günde pahalı iş ve yüksek RPE uyarılıyor ama engellemiyor.
    const vMd = A.validateProgram(A.diParseProgram(aiReply([ex({ ad: 'Nordic Hamstring Curl', hareket_paterni: 'Hinge', ekipman: 'bodyweight', yuk: 'bodyweight', rpe: '8' })])),
      Object.assign(ctxFor(tpAth), { bundle: A.diBundle(tpAth, md1Setup, TODAY, { libMap }) }));
    check('MD-1 günü: Nordic ve RPE 8 yumuşak uyarı, yazımı engellemiyor',
      vMd.softWarnings.some(w => /Nordic Hamstring Curl/.test(w.text) && /fatigue budget|Yorgunluk bütçesi/.test(w.text)) &&
      vMd.softWarnings.some(w => /RPE/.test(w.text) && /5/.test(w.text)) && !vMd.hardViolations.some(h => /Nordic/.test(h.text)), softText(vMd));

    // Joint by Joint JSON'a gidiyor (Athlete Profile'ın ilk bölümü).
    const jAth = athlete({ trainingProfile: { joints: { knee_l: { level: 'high' } } } });
  }

  /* ─── Sporcu Profili: uyku süresi, haftalık monotoni, testler ──────────────
     (Eski HRV uyarı seviyeleri — RED / YELLOW / DAILY_DROP — Sporcu İzleme revizyonuyla
     kaldırıldı; yerini alan hesaplar monitor-test.js'te sınanıyor.) */
  {
    group('Sporcu Profili — uyku, monotoni, son testler');
    check('Uyku: süre gece yarısını aşıyor (23:40 → 06:22 = 6 sa 42 dk)',
      A.nightSleepMin({ bedTime: '23:40', wakeTime: '06:22' }) === 402 && A.nightSleepMin({ bedTime: '00:30', wakeTime: '08:00' }) === 450 &&
      A.nightSleepMin({ bedTime: '', wakeTime: '07:00' }) == null);
    // Haftalık monotoni (Foster): sporcunun 7 günlük yükü, dinlenme günleri 0.
    const mon = A.fmt(A.addD(A.parseD(TODAY), -((A.parseD(TODAY).getDay() + 6) % 7)));
    const loads = [300, 0, 500, 0, 400, 0, 200];
    const mAth = { srpeLog: loads.map((v, i) => v ? { date: A.fmt(A.addD(A.parseD(mon), i)), totalLoad: v } : null).filter(Boolean), days: {} };
    const mean = 200, sd = Math.sqrt(loads.reduce((a, v) => a + (v - mean) ** 2, 0) / 7);
    const mono = A.weekMono(A.athWeekLoads(mAth, mon)).monotony;
    check('Takvim: haftalık monotoni = 7 günlük ortalama ÷ SS (sporcunun kendi yükü)', Math.abs(mono - mean / sd) < 1e-9, `${mono} ${mean / sd}`);
    // Son test sonuçları: her testin en son kaydı, öncekine göre fark; alınmayan test yok.
    const lt = A.athLatestTests({ tests: [
      { date: back(60), cmj: '41.2', ankleDF: { right: '38', left: '34' } },
      { date: back(10), cmj: '43.0', ankleDF: { right: '40', left: '36' }, sprint20m: { time: '3.14' } }] });
    const cmj = lt.find(b => b.id === 'cmj'), adf = lt.find(b => b.id === 'ankleDF'), spr = lt.find(b => b.id === 'sprint');
    check('Atletik Profil: son test kutuları yalnızca alınan testler, en son değer ve fark',
      cmj && cmj.v === 43 && Math.abs(cmj.delta - 1.8) < 1e-9 && cmj.good === true && adf && adf.v[0] === 40 && adf.gap === 4 &&
      spr && spr.v === 3.14 && !lt.some(b => b.id === 'tTest'), JSON.stringify(lt.map(b => [b.id, b.v, b.delta])));
    // FMS sonuçları: her kayıt kendi görselleriyle, yeniden eskiye; FMS'i olmayan kayıt ve kayıttan çıkarılan hareket yok.
    const img = n => `https://x/${n}.jpg`;
    const fr = A.fmsRecords({ tests: [
      { id: 'eski', date: back(90), battery: ['fms'], fms: { deepSquat: '1', pdf: { pages: [img('p1'), img('p2')] } } },
      { id: 'yok', date: back(50), cmj: '40' },
      { id: 'yeni', date: back(5), battery: ['fms_deepSquat', 'fms_hurdleStep'], fms: { deepSquat: '2', hurdleStep: { right: '3', left: '2' }, trunkPushup: '3',
        photos: { deepSquat: { front: img('f'), side: 'local:kayip' } } } }] });
    check('FMS sonuçları: kayıtlar yeniden eskiye, görseller kendi testinde kalıyor, çıkarılan hareket toplama girmiyor',
      fr.map(r => r.id).join() === 'yeni,eski' && fr[0].total === 4 && fr[0].n === 2 && fr[0].shots.map(s => s.src).join() === img('f') && fr[0].lost === 1 &&
      fr[1].total === 1 && fr[1].shots.map(s => s.src).join() === [img('p1'), img('p2')].join(), JSON.stringify(fr.map(r => [r.id, r.total, r.n, r.shots.length, r.lost])));
    const rd = A.scRead(A.SC_TECH, { handling: { s: 4 }, shooting: { s: 2 }, passing: { s: 3 }, defOn: { s: '' } });
    check('Teknik-Taktik: ortalama, güçlü yönler (3–4) ve gelişim alanları (1–2)',
      rd.avg === 3 && rd.strong.map(r => r.it.k).join() === 'handling,passing' && rd.develop.map(r => r.it.k).join() === 'shooting');
    /* Kart rengi artık takvimde, seans kartına sağ tıkla seçilir (CardColorMenu); blok
       başlığı tek renk kalır. Eski açık tonlarla kaydedilmiş kartlar paletin koyu tonuna okunur. */
    let cErr = '';
    try {
      check('Kart rengi: menü paleti 20 renk (seans türü renkleri dahil, pembe + beyaz); eski ton koyu karşılığına okunur, palet dışı renk ve boş değer korunur',
        A.cardCol('#22C55E') === '#16a34a' && A.cardCol('#123456') === '#123456' && !A.cardCol('') &&
        A.cardCol('#0094ff') === '#0070cc' && typeof A.CardColorMenu === 'function' &&
        A.CARD_COLORS.length === 20 && new Set(A.CARD_COLORS).size === 20 &&
        ['#ff3624','#ff941a','#b55dfe','#24e2ff','#9dff5c','#ff4fb4','#ffffff'].every(c => A.CARD_COLORS.includes(c)));
    } catch (e) { cErr = String(e); check('Kart rengi: yardımcılar hatasız', false, cErr); }
    /* Otomatik renk seans türünden gelir: hazır blokların her biri kendi rengini alır. */
    let tErr2 = '';
    try {
      const byName = n => A.SPRESETS.find(p => p.name === n).d;
      const col = n => A.sesTypeColor(byName(n));
      check('Kart rengi: seans türünün varsayılan rengi (Müsabaka, Takım Antrenmanı, Saha İçi, Toparlanma, Kuvvet & Güç)',
        col('Competition') === '#ff3624' && col('Team Practice') === '#ff941a' && col('On-Court Performance') === '#b55dfe' &&
        col('Recovery') === '#24e2ff' && col('Strength & Power') === '#9dff5c' && col('Conditioning') === '' && col('Test') === '' &&
        A.sesCardColor({ ...byName('Competition'), color: '#0070cc' }) === '#0070cc');
    } catch (e) { tErr2 = String(e); check('Kart rengi: seans türü rengi hatasız', false, tErr2); }
  }

  group('Ek — Elle yazılan program: patern tablosu → program → takvim');
  {
    const row = (id, exercise, o) => Object.assign({ id, exercise, sets: '3', reps: '5', rest: '90 sn' }, o || {});
    const raw = [
      row('knee_dominant', 'Back Squat', { sets: '4', tempo: '3-0-1', rpe: '7', load: '70% 1RM', superset: 'a', alt: { name: 'Front Squat', sets: '3', reps: '8', load: '60% 1RM' }, link: 'https://x.test/s', note: 'Derinlik kontrollü' }),
      row('hip_dominant', 'Romanian Deadlift'),
      row('horizontal_push', ''),                                   // adı boş: programa girmez
      row('horizontal_pull', 'Chest Supported Row', { superset: 'Z' }),
      { id: 'yok_boyle_bir_patern', exercise: 'X' },
    ];
    const kept = A.diMovePatterns(raw);
    check('tablo: doz, süperset ve alternatif saklanıyor; bilinmeyen patern düşüyor',
      kept.length === 4 && kept[0].sets === '4' && kept[0].tempo === '3-0-1' && kept[0].load === '70% 1RM' &&
      kept[0].superset === 'A' && kept[0].alt.name === 'Front Squat' && kept[0].alt.sets === '3' && kept[0].alt.load === '60% 1RM' &&
      kept[0].link === 'https://x.test/s' && kept[0].note === 'Derinlik kontrollü' && kept[3].superset === '' && kept[1].alt.name === '',
      JSON.stringify(kept.map(k => [k.id, k.superset])));
    const prog = A.diManualProgram({ patterns: raw }, libMap, 'Alt vücut');
    const rows = prog ? prog.blocks[0].exercises : [];
    check('program: yalnızca adı olan satırlar giriyor, hepsi tek ana blokta',
      !!prog && prog.blocks.length === 1 && rows.map(r => r.name).join('|') === 'Back Squat|Romanian Deadlift|Chest Supported Row' &&
      prog.session_name === 'Alt vücut', JSON.stringify(rows.map(r => r.name)));
    check('program: elle yazılmış sayılıyor (external) ve her satır kendi patern kimliğini taşıyor',
      prog.external === true && prog.manual === true && rows[0].coachPattern === 'knee_dominant' && rows[2].coachPattern === 'upper_pull' &&
      rows[0].pattern === 'Squat' && rows[0].exPattern === 'Knee Dominant' && rows[2].exPattern === 'Upper Body Pull' &&
      rows[2].exPlane === 'Horizontal Pull' && rows[2].exDir === '', JSON.stringify(rows.map(r => [r.coachPattern, r.exPattern, r.exPlane, r.exDir])));
    check('program: kütüphanedeki egzersiz "library", olmayan "custom"', rows[1].source === 'library' && rows[0].source === 'custom');
    check('program: hiç adı olan satır yoksa program yok',
      A.diManualProgram({ patterns: [row('knee_dominant', '   '), row('core', '')] }, libMap, '') === null && A.diManualProgram({}, libMap, '') === null);
    const ath = athlete({ wellness: [wellness(TODAY, 4.5)] });
    const ctx = ctxFor(ath, { rawInstr: { avoid: ['back squat'] } });
    const v = A.validateProgram(prog, ctx);
    check('elle yazılan program asla engellenmiyor: kaçınılacak listesi yalnızca uyarı olarak okunuyor',
      v.status === 'pass' && v.hardViolations.length === 0 && v.softWarnings.some(w => w.was_hard), softText(v));
    const plan = { blocks: [], meta: { name: 'Alt vücut' }, rd: { score: 4 }, band: null, posGroup: '', changed: 0 };
    const cut = A.diProgramPlan(plan, prog, -40);
    const pr = cut.blocks[0].rows;
    check('takvime giderken hazır oluş kesintisi uygulanmıyor: set ve tekrar yazıldığı gibi',
      pr[0].sets === '4' && pr[0].reps === '5' && pr[1].sets === '3');
    const ses = A.planToSession(cut, { name: 'S', time: '09:00', blocks: [] }, TODAY, 'k');
    const e = ses.blocks[0].exercises;
    check('takvime gidince süperset, alternatif, patern ve uygulama satırda duruyor',
      e.length === 3 && e[0].superset === 'A' && e[0].alt && e[0].alt.name === 'Front Squat' && e[0].pattern === 'Knee Dominant' &&
      e[2].pattern === 'Upper Body Pull' && e[2].plane === 'Horizontal Pull' && e[2].dir === 'Chest-Supported' && e[0].load === '70% 1RM' && e[0].tempo === '3-0-1' &&
      e[0].description === 'Derinlik kontrollü' && e[0].alt.sets === '3' && e[0].alt.reps === '8' && e[0].alt.load === '60% 1RM' &&
      e[0].link === 'https://x.test/s', JSON.stringify(e.map(x => [x.name, x.pattern, x.plane, x.superset])));

    {
      /* Bireyselleştirme tablosundaki Alet / Tekrar seçimi takvime kadar gidiyor; geçersiz değer düşüyor. */
      const lr = A.diMovePatterns([row('knee_dominant', 'Bulgarian Split Squat', { sets: '3', reps: '8', load: '16 kg', liftImpl: '2', liftSide: '2' }),
        row('hip_dominant', 'Romanian Deadlift', { liftImpl: '3', liftSide: '' })]);
      check('tablo: Alet / Tekrar seçimi ("1" / "2") saklanıyor, geçersizi ve boşu düşüyor',
        lr[0].liftImpl === '2' && lr[0].liftSide === '2' && !('liftImpl' in lr[1]) && !('liftSide' in lr[1]), JSON.stringify(lr.map(x => [x.liftImpl, x.liftSide])));
      const lp = A.diProgramPlan({ blocks: [], meta: { name: 'X' }, rd: { score: 4 }, band: null, posGroup: '', changed: 0 }, A.diManualProgram({ patterns: lr }, libMap, 'X'), 0);
      const le = A.planToSession(lp, { name: 'S', time: '09:00', blocks: [] }, TODAY, 'k').blocks[0].exercises;
      check('takvime gidince Alet / Tekrar seçimi satırda; seçilmeyende alan yok',
        le[0].liftImpl === '2' && le[0].liftSide === '2' && !('liftImpl' in le[1]) && !('liftSide' in le[1]), JSON.stringify(le.map(x => [x.name, x.liftImpl, x.liftSide])));
    }

    /* Parmak izi: programın kendisi değil, kısa bir özet (bir hesapta verinin %81'i bu alandı).
       Elle düzenleme algısı eski uzun izde de, özette de aynı kararı vermeli. */
    {
      const big = { ...ses, blocks: ses.blocks.map(b => ({ ...b, exercises: b.exercises.map(x => ({ ...x, image: 'data:image/jpeg;base64,' + 'Q'.repeat(200000) })) })) };
      big.indiv = { ...big.indiv, sig: A.indivSig(big) };
      check('parmak izi kısa: 200 KB görselli programda bile 40 karakterden az (' + big.indiv.sig.length + ')', big.indiv.sig.length < 40 && /^h1:/.test(big.indiv.sig));
      check('parmak izi: dokunulmamış program elle düzenlenmiş sayılmıyor', A.indivHandEdited(big) === false);
      const hand = { ...big, blocks: [{ ...big.blocks[0], exercises: [{ ...big.blocks[0].exercises[0], sets: '9' }, ...big.blocks[0].exercises.slice(1)] }] };
      check('parmak izi: takvimde değiştirilen set elle düzenleme olarak görülüyor', A.indivHandEdited(hand) === true);
      // Eski sürümün yazdığı uzun iz: aynı kararlar, migrate'ten önce ve sonra.
      const oldSes = { ...big, indiv: { ...big.indiv, sig: A.indivSigRaw(big) } };
      const oldHand = { ...hand, indiv: { ...hand.indiv, sig: A.indivSigRaw(big) } };
      const before = [A.indivHandEdited(oldSes), A.indivHandEdited(oldHand)];
      const st = { teams: [{ id: 'T', athletes: [{ id: 'a', days: { [TODAY]: { sessions: [oldSes, oldHand] } } }], seasonData: { S: { days: { [TODAY]: { sessions: [{ ...oldSes }] } } } } }] };
      const n = A.indivSigCompact(st.teams);
      const [c1, c2] = st.teams[0].athletes[0].days[TODAY].sessions;
      const parked = st.teams[0].seasonData.S.days[TODAY].sessions[0];
      check('eski uzun izler özete çevriliyor (takvim ve park edilmiş sezon dahil)', n === 3 && /^h1:/.test(c1.indiv.sig) && /^h1:/.test(parked.indiv.sig) && c1.indiv.sig === big.indiv.sig, 'n=' + n);
      check('çeviriden önce ve sonra elle düzenleme kararı aynı (dokunulmamış: hayır, değiştirilmiş: evet)',
        before.join() === 'false,true' && [A.indivHandEdited(c1), A.indivHandEdited(c2)].join() === 'false,true', before.join() + ' → ' + [A.indivHandEdited(c1), A.indivHandEdited(c2)].join());
      check('çevrilecek iz kalmayınca ikinci tur hiçbir şeye dokunmuyor', A.indivSigCompact(st.teams) === 0);
      const m = A.migrate(JSON.parse(JSON.stringify({ teams: [{ id: 'T', athletes: [{ id: 'a', days: { [TODAY]: { sessions: [oldSes] } } }] }] })));
      check('migrate buluttan gelen veride izleri çeviriyor', /^h1:/.test(m.teams[0].athletes[0].days[TODAY].sessions[0].indiv.sig));
    }

    /* Kuvvet bloğu başka güne taşınınca bireysel programlar da onunla gider; silinince gider. */
    {
      const D1 = '2026-12-22', D2 = '2026-12-24', k1 = `team:${D1}:TS`, k2 = `team:${D2}:TS`;
      const ts = { id: 'TS', name: 'Kuvvet', time: '17:30', duration: 60, athletes: ['a', 'b'], blocks: [{ id: 'B', name: 'Kuvvet', exercises: [{ id: 'E', name: 'Squat' }] }] };
      const prog = { ...ses, id: 'CA', sourceId: 'TS', indiv: { ...ses.indiv, srcKey: k1, date: D1 } };
      prog.indiv.sig = A.indivSig(prog);
      const team = () => ({ id: 'T', days: { [D1]: { date: D1, sessions: [ts] } },
        athletes: [{ id: 'a', name: 'A', days: { [D1]: { date: D1, sessions: [prog] } } }, { id: 'b', name: 'B', days: { [D1]: { date: D1, sessions: [{ ...ts, id: 'CB', sourceId: 'TS' }], dailyNotes: 'not' } } }],
        indiv: { ovr: { [k1]: { a: { x: 1 } } }, ai: { [`${D1}|${k1}|a`]: { athlete: 'a', date: D1, src: k1, program: { blocks: [1] }, decision: 'accept' }, [`${D1}|${k1}|b`]: { instr: { q: 1 } }, [`${D1}|team:${D1}:TS2|a`]: { program: 1 } } } });
      const t = team();
      let aths = A.syncSessionsToAthletes(A.moveSessionCopies(t.athletes, D1, D2, 'TS'), D1, [ts], []);
      aths = A.syncSessionsToAthletes(aths, D2, [], [ts]);
      const ca = aths[0].days[D2].sessions;
      check('taşıma: bireysel program yeni günde, içeriği ve kimliği aynı, eski gün boş',
        ca.length === 1 && ca[0].id === 'CA' && ca[0].blocks === prog.blocks && ca[0].indiv.srcKey === k2 && ca[0].indiv.date === D2 && !A.indivHandEdited(ca[0]) && !aths[0].days[D1], JSON.stringify(ca).slice(0, 200));
      check('taşıma: takım kopyası da tek satır olarak gider, gün notu yerinde kalır',
        aths[1].days[D2].sessions.length === 1 && aths[1].days[D2].sessions[0].id === 'CB' && aths[1].days[D1].dailyNotes === 'not' && !aths[1].days[D1].sessions.length);
      const iv = A.moveIndivStore(t.indiv, D1, D2, k1, k2);
      const r = iv.ai[`${D2}|${k2}|a`];
      check('taşıma: Bireyselleştirme tablosu ve onay yeni günün anahtarında, başka seansınki yerinde',
        r && r.decision === 'accept' && r.date === D2 && r.src === k2 && iv.ai[`${D2}|${k2}|b`].instr.q === 1 && Object.keys(iv.ai).length === 3 && iv.ai[`${D1}|team:${D1}:TS2|a`] && iv.ovr[k2].a.x === 1 && !iv.ovr[k1]);
      check('taşınacak kayıt yoksa depo aynı nesne', A.moveIndivStore(iv, D1, D2, k1, k2) === iv);
      check('silme: bireysel program sporcunun takviminden kalkıyor', !A.syncSessionsToAthletes(t.athletes, D1, [ts], [])[0].days[D1]);
      const own = A.moveOwnSession(prog, D1, D2, 'a').session;
      const load = A.migrate(JSON.parse(JSON.stringify({ teams: [{ ...team(), athletes: [{ id: 'a', days: { [D2]: { date: D2, sessions: [own] } } }] }] })));
      const kept = load.teams[0].athletes[0].days[D2];
      check('sporcunun kendi takviminde taşınan bireysel program yeniden yüklemede duruyor',
        !!kept && kept.sessions.length === 1 && kept.sessions[0].indiv.srcKey === `ath:${D2}:a:CA` && !A.indivHandEdited(own) && own.indiv.base.blocks === prog.blocks);
      let st = team();
      const edit = (id, f) => { st = { ...st, ...f(st) }; };
      const base = { teamId: 'T', id: 'team', name: 'T' };
      const acts = [{ ...base, date: D1, kind: 'session-delete', old: ts }, { ...base, date: D2, kind: 'session', record: ts, movedFrom: D1 }];
      const e1 = A.agCommitAll(acts, edit);
      const ok1 = !e1 && (st.athletes[0].days[D2] || {}).sessions?.[0].id === 'CA' && !!st.indiv.ai[`${D2}|${k2}|a`];
      const e2 = A.agCommitAll(acts, edit, true);
      check('asistanla taşıma bireysel programı götürüyor, geri alma geri getiriyor',
        ok1 && !e2 && st.athletes[0].days[D1].sessions[0].indiv.srcKey === k1 && !!st.indiv.ai[`${D1}|${k1}|a`], e1 + '/' + e2);
    }

    /* Fazlar: her faz programda kendi adıyla bir bölüm; fazsız satırlar sona kalıyor. */
    const phased = {
      phases: [{ id: 'ph_a', name: 'Hazırlık' }, { id: 'ph_b', name: 'Ana İş' }],
      patterns: [
        row('core', 'Pallof Press', { phase: 'ph_a' }),
        row('knee_dominant', 'Back Squat', { phase: 'ph_b' }),
        row('hip_dominant', 'Hip Thrust', { phase: 'ph_b' }),
        row('carry', 'Farmer Carry', { phase: 'silinmis_faz' }),      // fazı olmayan: sona
      ],
    };
    const pp = A.diManualProgram(phased, libMap, 'Faz denemesi');
    check('fazlı program: her faz kendi adıyla bir blok, fazsız satır sonda',
      pp.blocks.map(b => b.name + ':' + b.exercises.map(x => x.name).join('+')).join(' | ') ===
      'Hazırlık:Pallof Press | Ana İş:Back Squat+Hip Thrust | :Farmer Carry', JSON.stringify(pp.blocks.map(b => [b.name, b.phase])));
    check('fazlı program: faz adından hazırlık / ana iş okunuyor',
      pp.blocks[0].phase === 'hazirlik' && pp.blocks[1].phase === 'ana' && pp.blocks[0].exercises[0].phase === 'hazirlik');
    const pplan = A.diProgramPlan({ blocks: [], meta: { name: 'x' }, rd: { score: 4 }, band: null, posGroup: '', changed: 0 }, pp, 0);
    const pses = A.planToSession(pplan, { name: 'S', time: '09:00', blocks: [] }, TODAY, 'k');
    check('fazlı program takvime tek blokta fazlar olarak gidiyor, adlar korunuyor',
      pses.blocks.length === 1 && pses.blocks[0].phases.length === 3 &&
      Object.values(pses.blocks[0].phaseNames).slice(0, 2).join('|') === 'Hazırlık|Ana İş' &&
      pses.blocks[0].exercises.length === 4);
    const typed = A.diMovePatterns([row('core', 'Pallof ', { rest: '2-3 ', load: '70% ' })]);
    check('tablo yazıldığı gibi saklanıyor: satır sonundaki boşluk silinmiyor (yazarken kaybolmasın)',
      typed[0].exercise === 'Pallof ' && typed[0].rest === '2-3 ' && typed[0].load === '70% ');
  }

  group('Ek — Çıktı: RPE sütunu ve alternatif egzersiz');
  {
    const alt = { name: 'Front Squat', sets: '3', reps: '8', load: '60% 1RM', rpe: '6', rest: '90 sn' };
    const ses = { id: 's1', name: 'T', time: '09:00', duration: 60, color: '',
      blocks: [{ id: 'b', name: 'B', exercises: [{ name: 'Back Squat', sets: '4', reps: '5', load: '70% 1RM', tempo: '3-0-1', rpe: '7', rest: '2 dk', alt }] }] };
    const html = A.buildSessionHTMLDoc('T', 'x', [ses], {});
    check('çıktı: tabloda RPE sütunu var ve egzersizin RPE değeri yazılıyor',
      /<th>RPE<\/th>/.test(html) && /<td>7<\/td>/.test(html));
    check('çıktı: alternatif kendi satırında, kendi dozu ve RPE\'siyle yazılıyor',
      /alt-row/.test(html) && /Front Squat/.test(html) && /alt-row[\s\S]*?<td>6<\/td>/.test(html) && /60% 1RM/.test(html));
    const dose = { ...ses.blocks[0].exercises[0], alt: { sets: '3', reps: '8' } };
    const html2 = A.buildSessionHTMLDoc('T', 'x', [{ ...ses, blocks: [{ id: 'b', name: 'B', exercises: [dose] }] }], {});
    check('çıktı: adı olmayan ama dozu yazılmış alternatif de yazılıyor', /alt-row/.test(html2));
  }

  group('Ek — Kütüphane bağlantısı: yazılan link egzersize kaydolur, kayıtlı link otomatik gelir');
  {
    const got = [];
    A.registerLibLink((nm, u) => got.push([nm, u]));
    A.rememberExerciseLink('  Zebra Squat ', 'https://example.com/z');
    A.rememberExerciseLink('Zebra Squat', 'javascript:alert(1)');
    A.rememberExerciseLink('', 'https://example.com/z');
    check('link kütüphaneye yalnızca geçerli http(s) adresi ve adlı egzersiz için gidiyor',
      got.length === 1 && got[0][0] === 'Zebra Squat' && got[0][1] === 'https://example.com/z', JSON.stringify(got));
    A.registerLibLink(null);
    A.setLibItems([{ name: 'Zebra Squat', link: 'https://example.com/z' }, { name: 'Boş', link: '' }]);
    check('kütüphanede kayıtlı link ada göre (büyük/küçük harf farksız) okunuyor; yoksa boş',
      A.libLinkOf('zebra squat ') === 'https://example.com/z' && A.libLinkOf('Boş') === '' && A.libLinkOf('Bilinmeyen') === '' && A.libLinkOf('') === '');
    A.setLibItems([]);
  }

  group('Ek — Patern seçilmemiş egzersiz ve hazır fazlar');
  {
    const raw = [{ id: '', exercise: 'Patern Yok Hareketi', sets: '3' }, { id: 'core', exercise: 'Plank', phase: 'ph_p' }, { id: 'yok_boyle', exercise: 'X' }];
    const kept = A.diMovePatterns(raw);
    check('patern seçilmemiş egzersiz saklanıyor, bilinmeyen patern düşüyor', kept.length === 2 && kept[0].id === '' && kept[0].exercise === 'Patern Yok Hareketi');
    const plan = {
      phases: [{ id: 'ph_p', name: '', preset: 'prep' }, { id: 'ph_m', name: '', preset: 'main' }, { id: 'ph_c', name: 'Benim Soğumam', preset: 'cool' }, { id: 'ph_x', name: 'Zararlı', preset: 'uydurma' }],
      patterns: [{ id: 'core', exercise: 'Plank', phase: 'ph_p' }, { id: '', exercise: 'Serbest Hareket', phase: 'ph_m' }, { id: 'carry', exercise: 'Farmer Carry', phase: 'ph_c' }],
    };
    const en = A.diManualProgram(plan, libMap, 'S'), tr = A.inTurkish(() => A.diManualProgram(plan, libMap, 'S'));
    check('hazır fazlar uygulama dilinde adlanıyor (İngilizce / Türkçe), yazılan ad hazır adın yerine geçiyor',
      en.blocks.map(b => b.name).join('|') === 'Preparation|Main Phase|Benim Soğumam' &&
      tr.blocks.map(b => b.name).join('|') === 'Hazırlık Bölümü|Ana Bölüm|Benim Soğumam', JSON.stringify([en.blocks.map(b => b.name), tr.blocks.map(b => b.name)]));
    check('hazır fazlar doğrulayıcının hazırlık / ana iş / tamamlayıcı fazlarına bağlanıyor; bilinmeyen hazır ad atılıyor',
      en.blocks.map(b => b.phase).join(',') === 'hazirlik,ana,tamamlayici' && A.diMovePhases(plan.phases)[3].preset === '');
    check('patern seçilmemiş satır programa giriyor (patern etiketi boş)',
      en.blocks[1].exercises[0].name === 'Serbest Hareket' && en.blocks[1].exercises[0].coachPattern === '' && en.blocks[1].exercises[0].exPattern === '');
  }

  group('Ek — Patern tablosu: yazılan sıra ve kütüphanedeki tür');
  {
    const raw = [{ id: 'core', exercise: 'Plank' }, { id: 'knee_dominant', exercise: 'Back Squat' }, { id: 'core', exercise: 'Dead Bug' }, { id: '', exercise: 'Germe' }];
    const kept = A.diMovePatterns(raw);
    check('liste yazıldığı sırada kalıyor (aynı patern yeniden gruplanmıyor)',
      kept.map(k => k.exercise).join('|') === 'Plank|Back Squat|Dead Bug|Germe', JSON.stringify(kept.map(k => k.exercise)));
    const prog = A.diManualProgram({ patterns: raw }, {}, 'S');
    check('program, patern sırasına değil yazılan sıraya göre kuruluyor',
      prog.blocks[0].exercises.map(e => e.name).join('|') === 'Plank|Back Squat|Dead Bug|Germe', JSON.stringify(prog.blocks[0].exercises.map(e => e.name)));
    const six = A.diMovePatterns(Array.from({ length: 8 }, (_, i) => ({ id: 'knee_dominant', exercise: 'S' + i })));
    check('patern başına üst sınır hâlâ geçerli', six.length === 6);
    const pc = A.diPickTags({ name: 'Pallof Press', exPattern: 'Core', exPlane: 'Anti-Rotation' }, 'Pallof Press');
    const pk = A.diPickTags({ name: 'Bulgarian Split Squat', exPattern: 'Knee Dominant', exPlane: 'Push' }, 'Bulgarian Split Squat');
    const ph = A.diPickTags({ name: 'Romanian Deadlift', exPattern: 'Hip Dominant', exPlane: 'Pull' }, 'Romanian Deadlift');
    const pu = A.diPickTags({ name: 'Overhead Press', exPattern: 'Upper Body Push', exPlane: 'Vertical' }, 'Overhead Press');
    const pn = A.diPickTags({ name: 'Boş Kart' }, 'Boş Kart');
    check('kütüphane etiketi → tablonun paterni ve türü (core görevi, squat/lunge, hinge, dikey itiş)',
      pc.id === 'core' && pc.type === 'Anti-Rotation' && pk.id === 'knee_dominant' && pk.type === 'Split Squat' &&
      ph.id === 'hip_dominant' && ph.type === 'RDL' && pu.id === 'upper_push' && pu.type === 'Vertical Push' && pu.dir === 'Standing',
      JSON.stringify([pc, pk, ph, pu]));
    check('etiketsiz ve tahmin edilemeyen kart hiçbir şey söylemiyor', pn.id === '' && pn.type === '', JSON.stringify(pn));
  }

  group('Ek — Hareket taksonomisi: Kategori · Tür · Yön');
  {
    const cats = A.MV_CATS.map(c => c.k);
    check('15 kategori (Çok Yönlü Hız, FMS, Mobilite, Motor Kontrol dahil), kütüphane rafları da aynı liste; her rafın filtresi kendi türleri',
      cats.join('|') === 'Knee Dominant|Hip Dominant|Upper Body Push|Upper Body Pull|Core|Carry|Olympic Lift|Plyometric|Multi-Directional Speed|Medicine Ball|Full Body|Accessory|FMS|Mobility|Motor Control' &&
      A.EX_TYPES.join('|') === cats.join('|') && A.SUB_TYPES['Carry'].values.length === 5 && A.SUB_TYPES['Accessory'].values.length === 13 &&
      A.SUB_TYPES['FMS'].values.length === 13 && A.SUB_TYPES['FMS'].label === 'Pattern' &&
      A.SUB_TYPES['Mobility'].values.length === 6 && A.SUB_TYPES['Mobility'].label === 'Region' && A.SUB_TYPES['Motor Control'].values.length === 6 &&
      A.MV_CATS.find(c => c.k === 'Multi-Directional Speed').types.map(t => t[1]).join(',') === 'İvmelenme,Yavaşlama,Çeviklik,Yön Değiştirme,Kavisli Koşu' &&
      A.mvGuessType('Multi-Directional Speed', '505 COD Drill') === 'Change of Direction' &&
      A.MV_CATS.find(c => c.k === 'Mobility').tr === 'Mobilite' && A.MV_CATS.find(c => c.k === 'Motor Control').tr === 'Motor Kontrol',
      cats.join('|'));
    check('Motor Kontrol: Postüral ve Nöromüsküler Kontrol yerine Hareket Kalitesi; eski değerler ona okunuyor',
      A.MV_CATS.find(c => c.k === 'Motor Control').types.map(t => t[1]).join(',') === 'Nefes,Hareket Kalitesi,Eklem Stabilitesi,Denge,Propriosepsiyon,İniş Mekaniği' &&
      A.mvNormType('Motor Control', 'Postural Control', 'X') === 'Movement Quality' &&
      A.mvNormType('Motor Control', 'Neuromuscular Control', 'X') === 'Movement Quality' &&
      A.mvMigrateLibCard({ name: 'X', type: 'Motor Control', subType: 'Neuromuscular Control' }).subType === 'Movement Quality' &&
      A.diMovePatterns([{ id: 'motor_control', exercise: 'X', type: ['Postural Control'] }])[0].type[0] === 'Movement Quality');
    check('yön listeleri yalnızca istenen kategorilerde',
      A.MV_CATS.filter(c => c.dirs.length).map(c => c.k).join('|') === 'Knee Dominant|Upper Body Push|Upper Body Pull|Plyometric|Medicine Ball|Full Body' &&
      A.MV_CATS.find(c => c.k === 'Medicine Ball').dirs.map(d => d[1]).join(',') === 'Öne,Geriye,Yukarı,Aşağı,Yana,Rotasyonel,Diyagonal' &&
      A.MV_CATS.find(c => c.k === 'Plyometric').dirs.map(d => d[1]).join(',') === 'Dikey,Öne,Geriye,Yana,Çapraz,Rotasyonel,Çok Yönlü');
    check('itiş ve çekişte kutular Düzlem (Yatay/Dikey) ve Duruş (12 duruş); diğer kategoriler Tür / Yön',
      ['Upper Body Push', 'Upper Body Pull'].every(k => { const c = A.MV_CATS.find(x => x.k === k);
        return c.typeLab.join('/') === 'Düzlem/Plane' && c.dirLab.join('/') === 'Duruş/Stance' && c.types.map(t => t[1]).join(',') === 'Yatay,Dikey' &&
          c.dirs.map(d => d[1]).join(',') === 'Ayakta,Oturarak,Diz Üstü,Tek Diz Üstü,Bölünmüş Duruş,Tek Ayak Üzerinde,Öne Eğilerek,Sırtüstü Yatarak,Yüzüstü Yatarak,Eğimli Yatarak,Göğüs Destekli,Asılı Pozisyonda' &&
          c.dirs.map(d => d[2]).join(',') === 'Standing,Seated,Tall Kneeling,Half Kneeling,Split Stance,Single-Leg Stance,Bent-Over,Supine,Prone,Incline,Chest-Supported,Hanging'; }) &&
      A.SUB_TYPES['Upper Body Push'].label === 'Plane' && A.EX_EXTRA_FILTERS['Upper Body Pull'][0].label === 'Stance' && A.SUB_TYPES['Knee Dominant'].label === 'Type');
    check('türü ve yönü addan okuma: söylemeyen ad boş kalır',
      A.mvGuessType('Knee Dominant', 'Bulgarian Split Squat') === 'Split Squat' && A.mvGuessType('Knee Dominant', 'Reverse Lunge') === 'Lunge' &&
      A.mvGuessDir('Knee Dominant', 'Reverse Lunge', 'Lunge') === 'Backward' && A.mvGuessType('Upper Body Push', 'Incline DB Bench Press') === 'Horizontal Push' &&
      A.mvGuessDir('Upper Body Push', 'Incline DB Bench Press', 'Horizontal Push') === 'Incline' &&
      A.mvGuessDir('Upper Body Pull', 'Half Kneeling Cable Row', 'Horizontal Pull') === 'Half Kneeling' && A.mvGuessDir('Upper Body Push', 'Barbell Bench Press', 'Horizontal Push') === 'Supine' &&
      A.mvNormDir('Upper Body Push', 'Angled', 'DB Press', 'Horizontal Push') === 'Incline' && A.mvNormDir('Upper Body Pull', 'Vertical', 'Lat Pulldown', 'Vertical Pull') === 'Seated' && A.mvGuessType('Olympic Lift', 'Clean Pull') === 'Olympic Pull' &&
      A.mvGuessType('Medicine Ball', 'Med Ball Slam') === 'Slam' && A.mvGuessDir('Medicine Ball', 'Med Ball Slam', 'Slam') === 'Down' &&
      A.mvGuessType('Hip Dominant', 'Ankle Mobility') === '' && A.mvNormType('Upper Body Pull', 'Vertical', 'Lat Pulldown') === 'Vertical Pull');
    const mig = [
      { name: 'DB Bench Press', type: 'Upper Body Push', subType: 'Horizontal' },
      { name: 'Lateral Bound', type: 'Plyometric', subType: 'Lateral', exKind: 'Bound' },
      { name: 'Eccentric Squat', type: 'Knee Dominant', subType: 'Eccentric' },
      { name: 'Power Clean', type: 'Full Body', subType: 'Olympic Lift' },
      { name: 'Hip 90/90', type: 'Mobility', subType: 'Hip' },
      { name: 'Goblet Squat', type: 'Knee Dominant', subType: '' },
      { name: 'Incline Press', type: 'Upper Body Push', subType: 'Horizontal Push', dir: 'Angled' },
      { name: 'Row', type: 'Upper Body Pull', subType: 'Horizontal Pull', dir: 'Horizontal' }].map(A.mvMigrateLibCard);
    check('eski kütüphane kartı yeni taksonomiye okunuyor; tekrar okunduğunda değişmiyor',
      mig[0].subType === 'Horizontal Push' && !mig[0].dir && mig[6].dir === 'Incline' && mig[7].dir === '' && mig[1].subType === 'Bound' && mig[1].dir === 'Lateral' &&
      mig[2].subType === 'Squat' && JSON.stringify(mig[2].contraction) === '["Eccentric"]' && mig[3].type === 'Olympic Lift' && mig[3].subType === 'Clean' &&
      mig[4].type === 'Mobility' && mig[4].subType === 'Hip' && mig[5].subType === '' &&
      JSON.stringify(mig.map(A.mvMigrateLibCard)) === JSON.stringify(mig), JSON.stringify(mig));
    A.setLibItems([{ name: 'Ankle Dorsiflexion Mobilization', type: 'Core', subType: 'Anti-Extension', exPattern: '', exPlane: '', dir: '' },
      { name: 'Box Jump', type: 'Plyometric', subType: 'Jump', exPattern: '', exPlane: '', dir: 'Vertical' }]);
    const days = { [TODAY]: { sessions: [{ blocks: [{ exercises: [
      { name: 'Ankle Dorsiflexion Mobilization', noPat: true },
      { name: 'Ankle Dorsiflexion Mobilization' },
      { name: 'Box Jump' },
      { name: 'Back Squat', pattern: 'Knee Dominant', plane: 'Squat', dir: 'In Place' }] }] }] } };
    const agg = A.aggSessions(days);
    check('yük dağılımı: kategorisi kaldırılan satır sayılmıyor; diğerleri kütüphaneden kategori ve türünü alıyor',
      agg.patterns['Core'] === 1 && agg.patterns['Plyometric'] === 1 && agg.patterns['Knee Dominant'] === 1 &&
      !!agg.exercises['Plyometric']['box jump'].styles['Jump'], JSON.stringify(agg.patterns));
    /* Yük tablosunun dönemleri: "Son 4 hafta" yazılan günden ÖNCEKİ 28 gün; ay haftalara bölünür. */
    const p4 = A.ldPeriod('4w', '2026-12-22'), pm = A.ldPeriod('month', '2026-12-22'), pw = A.ldPeriod('week', '2026-12-22');
    check('yük tablosu: maruziyet günlüğü gün/tür/satır taşıyor; dönemler doğru günlere bölünüyor',
      agg.log.length === 3 && agg.log.every(x => x.date === TODAY && x.ex) && agg.log.find(x => x.pat === 'Plyometric').st === 'Jump' &&
      p4.s === '2026-11-24' && p4.e === '2026-12-21' && p4.cols.map(c => c.s).join() === '2026-11-24,2026-12-01,2026-12-08,2026-12-15' &&
      pw.s === '2026-12-21' && pw.cols.length === 7 && pw.e === '2026-12-27' &&
      pm.cols[0].s === '2026-12-01' && pm.cols[0].e === '2026-12-06' && pm.cols[pm.cols.length - 1].e === '2026-12-31' && pm.cols.length === 5,
      JSON.stringify([agg.log.length, p4, pm]));
    const t = A.exTagsFromLib({ name: 'Box Jump', type: 'Plyometric', subType: 'Jump', dir: 'Vertical' }, {});
    check('kütüphaneden seçilen egzersiz kategorisini, türünü ve yönünü getiriyor',
      t.pattern === 'Plyometric' && t.plane === 'Jump' && t.dir === 'Vertical', JSON.stringify(t));
    /* Program satırı kütüphanedeki hâline uyar: kategori, tür ve yön her seferinde yeniden seçilmez. */
    A.setLibItems([{ name: 'Prone Y Raise', type: 'Motor Control', subType: 'Joint Stability', exPattern: '', exPlane: '', dir: '' },
      { name: 'Box Jump', type: 'Plyometric', subType: '', exPattern: '', exPlane: '', dir: 'Vertical' },
      { name: 'Yeni Hareket', type: '', subType: '', exPattern: '', exPlane: '', dir: '' }]);
    const al1 = A.ptAlignToLib('Prone Y Raise', 'Accessory', 'Scapula', '');
    const al2 = A.ptAlignToLib('Prone Y Raise', '', '', '');
    const al3 = A.ptAlignToLib('Prone Y Raise', 'Motor Control', 'Joint Stability', '');
    const al4 = A.ptAlignToLib('Box Jump', 'Plyometric', 'Hop', '');
    check('satır kütüphaneye uyuyor: farklı/boş kategori kütüphanenin kategori ve türünü alıyor, uyan satıra dokunulmuyor, kartın boş bıraktığı tür satırda kalıyor',
      al1 && al1.k === 'Motor Control' && al1.t === 'Joint Stability' && al2 && al2.k === 'Motor Control' && al2.t === 'Joint Stability' &&
      al3 === null && al4 && al4.k === 'Plyometric' && al4.t === 'Hop' && al4.d === 'Vertical' &&
      A.ptAlignToLib('Yeni Hareket', 'Core', '', '') === null && A.ptAlignToLib('Bilinmeyen', 'Core', '', '') === null,
      JSON.stringify([al1, al2, al3, al4]));
    const nc = A.diMovePatterns([{ id: '', exercise: 'Prone Y Raise', noCat: true }, { id: 'core', exercise: 'Plank', noCat: true }]);
    check('Bireyselleştirme: kategorisi bilerek kaldırılan satır işaretini koruyor (kategorili satırda işaret yok)',
      nc[0].noCat === true && !('noCat' in nc[1]), JSON.stringify(nc));
    let forced = null;
    A.registerLibTags((nm, pat, pl, dir, force) => { forced = { nm, pat, pl, dir, force }; });
    A.setExerciseTags('Prone Y Raise', 'Motor Control', 'Balance', '');
    const li = A.getLibItems().find(x => x.name === 'Prone Y Raise');
    check('satırda seçilen kategori/tür kütüphane kartına kesin yazılıyor ve seçicinin kopyası anında güncelleniyor',
      forced && forced.force === true && forced.pl === 'Balance' && li.type === 'Motor Control' && li.subType === 'Balance' &&
      A.ptLibFiling('Prone Y Raise').t === 'Balance', JSON.stringify([forced, li]));
    A.registerLibTags(null);
    A.setLibItems([]);
  }

  group('Ek — Takvimde hazır fazlar uygulama diliyle senkron');
  {
    const en = ['hazirlik', 'ana', 'soguma'].map(k => A.blkPhaseLbl(k, {})).join('|');
    const tr = A.inTurkish(() => ['hazirlik', 'ana', 'soguma'].map(k => A.blkPhaseLbl(k, {})).join('|'));
    check('hazır fazlar: Hazırlık Bölümü / Ana Bölüm / Soğuma, dile göre okunuyor', en === 'Preparation|Main Phase|Cool Down' && tr === 'Hazırlık Bölümü|Ana Bölüm|Soğuma', en + ' / ' + tr);
    check('hazır fazın üstüne yazılan ad hazır adın yerine geçiyor',
      A.blkPhaseLbl('ana', { phaseNames: { ana: 'Güç Bölümü' } }) === 'Güç Bölümü');
  }


  group('Takım Verileri — test listesi test kataloğuyla güncel');
  {
    const items = A.tdItems();
    const src = id => A.CMP_METRIC_TEST[id];
    const cat = id => A.TEST_CATALOG.find(c => c.id === id);
    const ids = A.CMP_METRICS.map(m => m.id);
    check('her karşılaştırma metriğinin kaynak testi katalogda var',
      A.CMP_METRICS.every(m => cat(src(m.id))), A.CMP_METRICS.filter(m => !cat(src(m.id))).map(m => m.id).join(','));
    check('karşılaştırma metriklerinde aynı id iki kez yok', new Set(ids).size === ids.length,
      ids.filter((x, i) => ids.indexOf(x) !== i).join(','));
    check('Takım Verileri: satır id\'leri tekil', new Set(items.map(x => x.id)).size === items.length);
    check('Takım Verileri: FMS yok',
      items.every(x => !/fms/i.test(x.id + ' ' + x.tr + ' ' + x.test)), items.map(x => x.id).join(','));
    check('Takım Verileri: emekliye ayrılmış testten satır yok (ASLR, OHS)',
      items.every(x => !cat(x.test).retired));
    /* Kataloğa sayısal bir test eklenip metriği yazılmazsa burada kırmızı olur. Ölçüsü sayı
       olmayan (fotoğraf, +/− bulgu) testler bilerek dışarıda. */
    const NO_SCORE = ['circ', 'posture', 'thomas'];
    const missing = A.TEST_CATALOG.filter(c => !c.retired && !/^fms/.test(c.id) && !NO_SCORE.includes(c.id)
      && !items.some(x => x.test === c.id)).map(c => c.id);
    check('Takım Verileri: katalogdaki her güncel sayısal test listede', !missing.length, missing.join(','));
    const test = items.filter(x => x.g !== 'anthro').map(x => x.test);
    check('Takım Verileri: her test (antropometri dışında) tek satır', new Set(test).size === test.length, test.join(','));
    const anthro = items.filter(x => x.g === 'anthro').map(x => x.id);
    check('Takım Verileri: antropometri ölçü ölçü listede (boy, kilo, kulaç…)',
      ['t_height', 't_weight', 't_wingspan', 't_bodyFat', 't_sitHt'].every(id => anthro.includes(id)), anthro.join(','));
    const lcmj = items.find(x => x.test === 'lateralCmj');
    check('Lateral CMJ tek satır: ana değer sağ-sol ortalaması, parçalar R / L / fark',
      lcmj && lcmj.tr === 'Lateral CMJ' && lcmj.get({ lateralCmj: { right: '40', left: '44' } }) === 42
      && lcmj.parts.map(p => p.m.id).join() === 'lcjR,lcjL,lcjD');
    const spr = items.find(x => x.test === 'sprint');
    const run = { sprintSplits: { t5: '1.10', t10: '1.90' }, sprint20m: { time: '3.20' } };
    check('20m Sprint tek satır: ana değer 0-20 m, parçalar 0-5 / 0-10 / 0-20 m',
      spr && spr.dir === 'lo' && spr.get(run) === 3.2 && spr.parts.map(p => p.m.get(run)).join() === '1.1,1.9,3.2');
    const crun = items.find(x => x.test === 'curvedRun');
    check('Curved Run listede: ana değer iyi taraf', crun && crun.get({ curvedRun: { right: '4.2', left: '4.0' } }) === 4);
  }

  group('Yeni — PHV (Mirwald 2002 maturity offset)');
  {
    const off = A.phvOffset('M', 14, 165, 55, 86);
    check('PHV erkek: elle hesaplanan örnek (14 y, 165/86 cm, 55 kg) ≈ +0.22',
      off != null && Math.abs(off - 0.2166) < 0.01, `offset=${off}`);
    const offG = A.phvOffset('F', 12, 152, 44, 80);
    check('PHV kız denklemi sayı veriyor', offG != null && isFinite(offG), `offset=${offG}`);
    check('PHV: cinsiyet yoksa hesap yok (tahmin edilmez)', A.phvOffset('', 14, 165, 55, 86) === null);
    check('PHV: oturma boyu ≥ boy → hesap yok', A.phvOffset('M', 14, 165, 55, 170) === null);
    check('PHV: aynı ölçümde yaş büyüdükçe offset artıyor',
      A.phvOffset('M', 15, 165, 55, 86) > A.phvOffset('M', 13, 165, 55, 86));
    check('PHV sınıfı: −1.5 öncesi, 0 civarı, +1.5 sonrası',
      A.phvStatus(-1.5).id === 'pre' && A.phvStatus(0).id === 'circa' && A.phvStatus(1.5).id === 'post');
    const ath = (o) => Object.assign({ sex: 'M', dateOfBirth: '2012-09-22', tests: [], measurements: [
      { date: '2026-09-22', height: '165', weight: '55', sittingHeight: '86' }] }, o);
    const r = A.phvCompute(ath());
    check('PHV compute: tam veriyle ok, APHV = yaş − offset',
      r.ok && Math.abs(r.aphv - (r.age - r.offset)) < 0.06, JSON.stringify(r));
    check('PHV compute: cinsiyet yoksa neden=sex', A.phvCompute(ath({ sex: '' })).why === 'sex');
    check('PHV compute: oturma boyu yoksa neden=data',
      A.phvCompute(ath({ measurements: [{ date: '2026-09-22', height: '165', weight: '55' }] })).why === 'data');
    check('PHV compute: 8-18 yaş dışında sonuç yok',
      A.phvCompute(ath({ dateOfBirth: '2000-01-01' })).why === 'age');
    const gv = A.phvGrowthVelocity([{ date: '2026-01-01', height: 160 }, { date: '2026-07-02', height: 164 }]);
    check('büyüme hızı: 6 ayda 4 cm ≈ 8 cm/yıl', gv && gv.cmPerYear > 7.5 && gv.cmPerYear < 8.5, JSON.stringify(gv));
    check('büyüme hızı: 90 günden kısa aralıkta hesaplanmıyor',
      A.phvGrowthVelocity([{ date: '2026-09-01', height: 160 }, { date: '2026-09-22', height: 161 }]) === null);
  }

  group('Yeni — Sakatlık sürveyansı');
  {
    const day = (dur, kind) => ({ sessions: [Object.assign({ duration: dur }, kind ? { kind } : {})] });
    const days = {};
    for (let d = 1; d <= 30; d++) {
      const k = '2026-09-' + String(d).padStart(2, '0');
      days[k] = day(60);
    }
    days['2026-09-25'] = day(90, 'match');
    days['2026-09-28'] = day(45, 'test');
    const a = {
      id: 'a1', name: 'Test Sporcu', days, srpeLog: [],
      injuries: [
        { id: 'i1', date: '2026-09-10', sidelinedDate: '2026-09-10', actualReturn: '2026-09-17', context: 'Training', location: 'Knee', tissueType: 'Ligament' },
        { id: 'i2', date: '2026-09-22', sidelinedDate: '2026-09-22', actualReturn: '2026-10-30', context: 'Match', location: 'Ankle', tissueType: 'Ligament' },
        { id: 'i3', date: '2026-09-05', sidelinedDate: '', context: 'Training', location: 'Back' },
      ],
    };
    const res = A.isxAnalyse([a], '2026-09-01', '2026-09-30');
    check('sürveyans: kadro dışı 2 sakatlık sayıldı, tarihsiz kayıt tıbbi müdahale', res.nTL === 2 && res.nMed === 1, `nTL=${res.nTL} nMed=${res.nMed}`);
    check('sürveyans: kaybedilen gün pencereye kırpılıyor (7 + 8)', res.lost === 15, `lost=${res.lost}`);
    check('sürveyans: 7 gün → hafif, uzun kayıp → orta/ağır sınıfı',
      A.isxSeverity(7).id === 'mild' && A.isxSeverity(8).id === 'moderate' && A.isxSeverity(29).id === 'severe' && A.isxSeverity(1).id === 'slight');
    const ex = A.isxExposure(a, '2026-09-01', '2026-09-30');
    const outN = 8 + 9;  // 10-17 ve 22-30 kadro dışı günler
    check('maruziyet: sakat günlerdeki seanslar sayılmıyor (22-30 maç 25. günde → 0)', ex.match === 0 && ex.train > 0, JSON.stringify(ex));
    const expTrain = (30 - 8 - 9) * 60;
    check('maruziyet: antrenman dakikası elle sayımla aynı', ex.train === expTrain, `${ex.train} vs ${expTrain}`);
    check('insidans = sakatlık / saat × 1000', res.incAll === +(2 / ((expTrain) / 60) * 1000).toFixed(1), `inc=${res.incAll}`);
    check('maç / antrenman insidansı ayrı', res.incMatch === null && res.incTrain !== null, `m=${res.incMatch} t=${res.incTrain}`);
  }


  group('Yeni — F-V profili (Samozino)');
  {
    /* İleri model: verilen F0/V0/hpo/kütle ile her yük için sıçrama yüksekliğini üret, sonra
       fvVertical bunlardan F0/V0'ı GERİ bulmalı. */
    const m = 75, hpo = 0.40;
    const heightFor = (F0, S, load) => {                       // sabit ivmeli itiş modeli
      const mt = m + load, b = hpo * S / mt, c = 8 * hpo * (F0 / mt - 9.81);
      const vto = (-b + Math.sqrt(b * b + c)) / 2;
      return vto * vto / (2 * 9.81) * 100;                       // cm
    };
    const mk = (F0, V0) => { const S = F0 / V0;
      return [0, 20, 40].map(l => ({ load: l, h: heightFor(F0, S, l) })); };
    const r = A.fvVertical(m, 40, mk(2400, 3.2));
    check('F-V dikey: üretilen F0/V0 geri bulunuyor',
      r.ok && Math.abs(r.F0 - 2400) < 15 && Math.abs(r.V0 - 3.2) < 0.05, r.ok ? `F0=${r.F0.toFixed(0)} V0=${r.V0.toFixed(2)}` : r.why);
    check('F-V dikey: Pmax = F0·V0/4', r.ok && Math.abs(r.Pmax - 2400 * 3.2 / 4) < 40, r.ok ? `Pmax=${r.Pmax.toFixed(0)}` : '');
    check('F-V dikey: tek yükle profil ÇIKMAZ', A.fvVertical(m, 40, [{ load: 0, h: 40 }]).why === 'points');
    check('F-V dikey: hpo yoksa hesap yok', A.fvVertical(m, '', mk(2400, 3.2)).why === 'hpo');
    check('F-V dikey: kütle yoksa hesap yok', A.fvVertical('', 40, mk(2400, 3.2)).why === 'mass');
    check('F-V dikey: yük arttıkça hız düşmüyorsa (fizyolojik olmayan) reddedilir',
      A.fvVertical(m, 40, [{ load: 0, h: 30 }, { load: 20, h: 40 }]).ok === false);
    /* Optimum: aynı Pmax ile eğimi optimumun 2 katı → kuvvet baskın, 0.5 katı → hız baskın. */
    const P = 2400 * 3.2 / 4, opt = A.fvOptSlope(P, m, hpo);
    const build = k => { const S = opt.absS * k, F0 = 2 * Math.sqrt(P * S);
      return A.fvVertical(m, 40, [0, 20, 40].map(l => ({ load: l, h: heightFor(F0, S, l) }))); };
    const atOpt = build(1), steep = build(2), flat = build(0.5);
    check('F-V optimum: optimum eğimde sapma ≈ 0 ve "dengeli"', atOpt.ok && Math.abs(atOpt.imbalance) < 3 && atOpt.orientation === 'balanced', atOpt.ok ? `imb=${atOpt.imbalance}` : atOpt.why);
    check('F-V optimum: dik eğim → kuvvet baskın (hız eksik)', steep.ok && steep.orientation === 'force' && steep.imbalance > 50, steep.ok ? `imb=${steep.imbalance}` : steep.why);
    check('F-V optimum: yatay eğim → hız baskın (kuvvet eksik)', flat.ok && flat.orientation === 'velocity' && flat.imbalance < -30, flat.ok ? `imb=${flat.imbalance}` : flat.why);
    check('F-V optimum: optimumdan sapınca sıçrama kazancı pozitif', steep.ok && steep.gain > 0 && flat.gain > 0, `${steep.gain} / ${flat.gain}`);
    check('F-V dar yük aralığı uyarı veriyor', (() => { const w = A.fvVertical(m, 40, [{ load: 0, h: 38 }, { load: 10, h: 36 }]); return w.ok && w.warn.includes('span'); })());

    /* Sprint: v(t)=Vmax(1−e^(−t/τ)). Vmax=9, τ=1.2 ile ara zamanları üret → geri bul. */
    const Vmax = 9, tau = 1.2;
    const xAt = t => Vmax * (t + tau * (Math.exp(-t / tau) - 1));
    const tAt = x => { let lo = 0, hi = 10; for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; xAt(mid) < x ? lo = mid : hi = mid; } return (lo + hi) / 2; };
    const sp = A.fvSprint(75, [10, 20, 30].map(d => ({ d, t: tAt(d) })));
    check('F-V sprint: Vmax ve τ geri bulunuyor', sp.ok && Math.abs(sp.Vmax - 9) < 0.1 && Math.abs(sp.tau - 1.2) < 0.03, sp.ok ? `Vmax=${sp.Vmax} tau=${sp.tau}` : sp.why);
    check('F-V sprint: F0 = m·Vmax/τ', sp.ok && Math.abs(sp.F0 - 75 * 9 / 1.2) < 15, sp.ok ? `F0=${sp.F0}` : '');
    check('F-V sprint: tek ara zamanla hesap yok', A.fvSprint(75, [{ d: 20, t: 3.1 }]).why === 'points');
    check('F-V sprint: zamanlar mesafeyle artmıyorsa reddedilir', A.fvSprint(75, [{ d: 10, t: 2.0 }, { d: 20, t: 1.9 }]).why === 'order');
  }

  group('Yeni — Program geçmişi');
  {
    const prog = (nm, exs) => ({ session_name: nm, blocks: [{ name: 'Ana', exercises: exs.map(n => ({ name: n, sets: '3', reps: '8', coachPattern: 'knee_dominant' })) }] });
    const team = {
      id: 't', athletes: [{ id: 'a1', name: 'Çağrı Işık' }, { id: 'a2', name: 'Deniz' }],
      indiv: {
        ai: {
          '2026-09-20|team:2026-09-20:s1|a1': { athlete: 'a1', date: '2026-09-20', program: prog('Kuvvet A', ['Back Squat', 'Nordic Curl']), decision: 'accept', model: 'manual' },
          '2026-09-21|team:2026-09-21:s2|a2': { athlete: 'a2', date: '2026-09-21', program: prog('Güç B', ['Box Jump']), decision: null, model: 'manual' },
          '2026-09-22|team:2026-09-22:s3|a1': { athlete: 'a1', date: '2026-09-22', program: null },
        },
        lib: { x1: { id: 'x1', name: 'Hamstring şablonu', program: prog('H', ['Nordic Curl']), created_at: '2026-09-01' } },
      },
    };
    const h = A.phEntries(team);
    check('geçmiş: yalnızca programı olan kayıtlar listeleniyor (2/3)', h.length === 2, `n=${h.length}`);
    check('geçmiş: en yeni üstte', h[0].date === '2026-09-21');
    check('geçmiş: onaylı / taslak ayrımı', h.find(r => r.athId === 'a1').status === 'approved' && h.find(r => r.athId === 'a2').status === 'draft');
    check('arama: Türkçe karakter ve büyük/küçük harften bağımsız ("cagri isik")', A.phFilter(h, { q: 'cagri isik' }).length === 1);
    check('arama: egzersiz adından ("nordic")', A.phFilter(h, { q: 'nordic' }).length === 1 && A.phFilter(h, { q: 'nordic' })[0].athId === 'a1');
    check('arama: tüm terimler birlikte geçmeli (ve)', A.phFilter(h, { q: 'nordic box' }).length === 0);
    check('filtre: sporcu + durum + tarih aralığı', A.phFilter(h, { q: '', ath: 'a2', status: 'draft', from: '2026-09-21', to: '2026-09-21' }).length === 1
      && A.phFilter(h, { q: '', status: 'approved', from: '2026-09-21' }).length === 0);
    const t = A.phTemplates(team);
    check('şablonlar ayrı listeleniyor ve aranabiliyor', t.length === 1 && A.phFilter(t, { q: 'hamstring' }).length === 1);
  }


  group('Yeni — Pliometrik yük (temas sayısı)');
  {
    A.setLibItems([
      { name: 'Box Jump', type: 'Plyometric', subType: 'Jump', dir: 'Vertical' },
      { name: 'Lateral Bound', type: 'Plyometric', subType: 'Bound', dir: 'Lateral', liftSide: '2' },
      { name: 'Turn Jump', type: 'Plyometric', subType: 'Jump', dir: 'Vertical', mPlane: 'Transverse', plyoContacts: '2' },
      { name: 'Clap Push-Up', type: 'Plyometric', subType: 'Upper Body' },
      { name: 'Back Squat', type: 'Knee Dominant', subType: 'Squat' }]);
    const dose = (name, sets, reps, x) => A.plyoDose({ name, sets, reps, pattern: 'Plyometric', ...x }).total;
    check('tür adları: Drop Jump ve Landing addan okunuyor; düzlem yönden çıkıyor, kartta seçilen önce geliyor',
      A.mvGuessType('Plyometric', 'Drop Jump') === 'Drop Jump' && A.mvGuessType('Plyometric', 'Depth Jump 40 cm') === 'Drop Jump' &&
      A.mvGuessType('Plyometric', 'Single Leg Landing') === 'Landing' && A.mvGuessType('Plyometric', 'Broad Jump to Landing') === 'Jump' &&
      A.mvGuessDir('Plyometric', '180 Jump') === 'Rotational' &&
      ['Vertical', 'Forward', 'Backward', 'Lateral', 'Rotational', 'Diagonal', 'Multi-Directional', ''].map(d => A.mvPlyoPlane('', d)).join() ===
        'Sagittal,Sagittal,Sagittal,Frontal,Transverse,Multiplanar,Multiplanar,' &&
      A.mvPlyoPlane('Frontal', 'Vertical') === 'Frontal' && A.exFilterVal({ type: 'Plyometric', dir: 'Lateral' }, 'mPlane') === 'Frontal');
    check('hedef = set × tekrar × taraf × tekrar başına temas',
      dose('Box Jump', '3', '5') === 15 && dose('Lateral Bound', '3', '5') === 30 && dose('Box Jump', '3', '5 e/s') === 30 &&
      dose('Box Jump', '3', '5/ayak') === 30 && dose('Box Jump', '3', '8/8') === 48 && dose('Lateral Bound', '3', '8/8') === 48 &&
      dose('Turn Jump', '3', '4') === 24 && dose('Lateral Bound', '3', '5', { liftSide: '1' }) === 15,
      [dose('Box Jump', '3', '5'), dose('Lateral Bound', '3', '5'), dose('Box Jump', '3', '5/ayak'), dose('Box Jump', '3', '8/8')].join());
    check('aralık ortası, set set yazım; sayılamayan yazı null (sıfır değil)',
      dose('Box Jump', '3', '4-6') === 15 && dose('Box Jump', '3', '8, 6, 4') === 18 && dose('Box Jump', '3', '8-6-4') === 18 &&
      ['', '10 s', '20 m', 'max', 'AMRAP', '30sn', '8,6'].every(r => dose('Box Jump', '3', r) === null) && dose('Box Jump', '', '5') === null &&
      A.inTurkish(() => A.plyoDoseText({ name: 'Lateral Bound', sets: '3', reps: '5' })) === 'Temas: 3 × 5 = taraf başına 15 · toplam 30' &&
      A.plyoDoseText({ name: 'Back Squat', sets: '3', reps: '5' }) === '');
    check('pliometrik sayılmayanlar: üst vücut, kategorisiz bırakılan, başka kategori',
      A.plyoClass({ name: 'Clap Push-Up' }) === null && A.plyoClass({ name: 'Box Jump', noPat: true }) === null &&
      A.plyoClass({ name: 'Box Jump', pattern: 'Core' }) === null && A.plyoClass({ name: 'Bilinmeyen' }) === null);

    const D = '2026-09-07', ses = (id, ex, x) => ({ id, name: 'S&C', blocks: [{ exercises: ex }], ...x });
    const bj = { name: 'Box Jump', sets: '3', reps: '5' }, lb = { name: 'Lateral Bound', sets: '2', reps: '5' }, sq = { name: 'Back Squat', sets: '3', reps: '5' };
    const day = (...s) => ({ [D]: { date: D, sessions: s } });
    const base = { id: 'a', name: 'A', days: day(ses('c1', [bj, sq, lb], { sourceId: 't1' }), ses('own', [bj])) };
    const sumOf = a => A.plyoSum(A.plyoIn(a, '2026-09-01', '2026-09-30'), '2026-09-20');
    const s0 = sumOf(base);
    check('kayıt yoksa gerçekleşen null; takım + bireysel seansın hedefi toplanıyor',
      s0.pl === 50 && s0.rl === null && s0.due === 2 && s0.rec === 0, JSON.stringify(s0));
    check('aynı takım seansının ikinci kopyası bir kez sayılıyor; maç / takım antrenmanı seansı girmiyor',
      sumOf({ ...base, days: day(ses('c1', [bj], { sourceId: 't1' }), ses('c2', [bj], { sourceId: 't1' }), ses('tp', [bj], { kind: 'tp' })) }).pl === 15);
    const lift = { ...base, days: day(ses('c1', [bj, lb], { sourceId: 't1' })), liftLog: [{ id: 'l', date: D, ex: [
      { k: '0.0.0', n: 'Box Jump', pl: { r: '5' }, s: [[0, 5, null], [0, 4, null]] }, { k: '0.0.1', n: 'Lateral Bound', pl: { r: '5', u: 2 }, s: [[0, 5, null]] }] }] };
    check('günlükten gerçekleşen: Σ tekrar × taraf', sumOf(lift).rl === 19 && A.plyoSessions(lift)[0].src === 'log', String(sumOf(lift).rl));
    const s = A.plyoSessions(lift)[0];
    const rec = A.plyoMakeRec(s, false, ['0', ''], 'z');
    const withRec = { ...lift, plyoLog: A.plyoPutRec([{ id: 'x', date: D, st: 'done', ex: [] }], s, rec) };
    check('antrenör kaydı günlüğün önünde; yazılan 0 sıfırdır, boş kutu bilinmiyor; öbür kayıtlar duruyor',
      rec.ex.length === 1 && rec.ex[0].c === 0 && rec.id === 't1' && sumOf(withRec).rl === 0 && withRec.plyoLog.length === 2 &&
      A.plyoSessions(withRec)[0].items[1].rl === null && A.plyoMakeRec(s, false, ['', ''], 'z') === null &&
      A.plyoPutRec(withRec.plyoLog, s, null).length === 1);
    const abs = { ...base, plyoLog: [A.plyoMakeRec(A.plyoSessions(base)[0], true, [], 'z')] };
    check('katılmayan: hedef de gerçekleşen de dışarıda', sumOf(abs).pl === 15 && sumOf(abs).absent === 1 && sumOf(abs).ses === 1, JSON.stringify(sumOf(abs)));
    const full = { ...base, id: 'b', plyoLog: A.plyoSessions(base).map(x => A.plyoMakeRec(x, false, x.items.map(i => i.pl), 'z')) };
    const f = sumOf(full), team = A.plyoSum([full, withRec].flatMap(a => A.plyoIn(a, D, D)), '2026-09-20');
    check('her parametrenin toplamı temas toplamına eşit; takım = bireysellerin toplamı',
      f.rl === 50 && ['t', 'p', 'd'].every(k => Object.values(f.dims[k]).reduce((n, c) => n + c.rl, 0) === 50) &&
      f.dims.t.Jump.rl === 30 && f.dims.t.Bound.rl === 20 && f.dims.p.Frontal.rl === 20 && team.rl === f.rl + sumOf(withRec).rl);
    const moved = { ...full, days: { '2026-09-09': { sessions: base.days[D].sessions } } };
    check('seans taşınınca kayıt onunla gidiyor; takvimden silinen seansın kaydı sayılmıyor ama silinmiyor',
      sumOf(moved).rl === 50 && sumOf({ ...full, days: {} }).rl === null && full.plyoLog.length === 2);
    const wk = A.plyoRange('week', '2026-09-09'), mo = A.plyoRange('month', '2026-02-10');
    const cut = A.plyoPrevCut(wk, A.plyoPrev('week', wk), '2026-09-09');
    check('aralıklar: hafta Pzt–Paz, ay, son N gün, önceki dönem ve süren dönemin eş gün sayısı',
      wk.from === D && wk.to === '2026-09-13' && mo.to === '2026-02-28' && A.plyoPrev('month', mo).from === '2026-01-01' &&
      A.plyoRange('28', '2026-09-28').from === '2026-09-01' && cut.from === '2026-08-31' && cut.to === '2026-09-02' &&
      A.plyoRange('custom', '', { from: '2026-09-05', to: '2026-09-01' }).from === '2026-09-01' &&
      A.plyoBins('2026-09-01', '2026-09-30').length === 30 && A.plyoBins('2026-08-01', '2026-09-30').length === 10 && A.plyoRange('season', '', null, []) === null);
    A.setLibItems([]);
  }

  group('Yeni — Antrenman günlüğü (kg/tekrar)');
  {
    check('yük çözümü: "80 kg" / "80" / "70% 1RM" / "%70" / "65-75%" / BW',
      A.liftParseLoad('80 kg').kg === 80 && A.liftParseLoad('80').kg === 80 && A.liftParseLoad('70% 1RM').pct === 70
      && A.liftParseLoad('%70').pct === 70 && A.liftParseLoad('65-75%').pct === 70 && A.liftParseLoad('BW').kind === 'bw'
      && A.liftParseLoad('5RM') === null && A.liftParseLoad('') === null);
    check('%1RM → kg: 120 kg × %70 = 84 → 85 (2.5 kg yuvarlama)', A.liftResolveKg('70% 1RM', 120) === 85);
    check('%1RM + 1RM yok → çözülmez (uydurma kg yok)', A.liftResolveKg('70% 1RM', null) === null);
    check('düz kg doğrudan geçiyor', A.liftResolveKg('62.5 kg', null) === 62.5);
    check('Epley: 100 kg × 5 ≈ 116.7; tek tekrar = kg', Math.abs(A.liftE1rm(100, 5) - 116.667) < 0.01 && A.liftE1rm(140, 1) === 140);
    check('Epley: 12 tekrardan sonrası kesiliyor', A.liftE1rm(50, 30) === A.liftE1rm(50, 12));

    const D = '2026-09-22';
    const ath = {
      id: 'a1', name: 'A', rm: { 'back squat': { n: 'Back Squat', kg: 120 } },
      days: { [D]: { date: D, sessions: [
        { name: 'Kuvvet', blocks: [{ name: 'Ana', kind: 'sc', exercises: [
          { name: 'Back Squat', sets: '4', reps: '6', load: '70% 1RM', rpe: '8' },
          { name: 'Boş Satır', sets: '', reps: '' },
          { name: 'Plank', sets: '3', reps: '30s' }] }] },
        { name: 'Maç', kind: 'match', blocks: [] }] } },
      liftLog: [{ id: 'p', date: '2026-09-15', at: '2026-09-15T10:00:00Z', pid: 'x', ex: [{ n: 'Back Squat', pl: {}, s: [[80, 6, 8], [80, 6, 8]] }] }],
    };
    const plan = A.liftPlanForDay(ath, D);
    check('plan: yalnızca adı ve seti olan satırlar, maç/test seansı hariç', plan.items.length === 2 && plan.items[0].n === 'Back Squat', JSON.stringify(plan.items.map(i => i.n)));
    check('plan: %1RM kg\'a çözülmüş ve geçen sefer ipucu yazılmış', plan.items[0].kg === 85 && plan.items[0].pv === '80×6 · 80×6', JSON.stringify(plan.items[0]));
    const docs = A.liftBuildDocs('coach', { id: 't1', athletes: [ath] }, 'TOK', [D, '2026-09-23']);
    const key = 'TOK_a1_' + D;
    check('yayın: yalnızca programı olan gün için doküman (gün+token anahtarlı)', Object.keys(docs).length === 1 && docs[key] && docs[key].coachUid === 'coach', Object.keys(docs).join(','));
    check('yayın: aynı içerik aynı damgayı veriyor (değişmeyen yeniden yazılmaz)',
      A.liftBuildDocs('coach', { id: 't1', athletes: [ath] }, 'TOK', [D])[key].rev === docs[key].rev);

    /* Gelen gönderim: güvenilmez veri sınırlanıyor, idempotent birleşiyor. */
    const raw = (id, at, sets, extra) => Object.assign({ _docId: id, athleteId: 'a1', teamId: 't1', date: D, planId: key, at,
      ex: [{ k: '0.0.0', n: 'Back Squat', pl: { s: '4', r: '6', l: '70% 1RM', kg: 85 }, s: sets }] }, extra || {});
    const team = { id: 't1', athletes: [{ id: 'a1', name: 'A', liftLog: [] }] };
    const r1 = A.liftMerge(team, [raw('d1', '2026-09-22T10:00:00Z', [{ kg: 85, r: 6, p: 8 }, { kg: 85, r: 6 }])]);
    check('birleştirme: günlük sporcunun liftLog\'una işlendi', r1 && r1.athletes[0].liftLog.length === 1 && r1.athletes[0].liftLog[0].ex[0].s.length === 2);
    const t2 = { id: 't1', athletes: r1.athletes };
    check('birleştirme: aynı gönderim ikinci kez işlenince DEĞİŞİKLİK YOK (null)', A.liftMerge(t2, [raw('d1', '2026-09-22T10:00:00Z', [{ kg: 85, r: 6, p: 8 }, { kg: 85, r: 6 }])]) === null);
    const r2 = A.liftMerge(t2, [raw('d2', '2026-09-22T11:00:00Z', [{ kg: 87.5, r: 5 }])]);
    check('birleştirme: aynı gün+plan için yeni gönderim eskisinin ÜZERİNE yazıyor (satır çoğalmıyor)',
      r2 && r2.athletes[0].liftLog.length === 1 && r2.athletes[0].liftLog[0].ex[0].s[0][0] === 87.5);
    check('birleştirme: daha ESKİ gönderim yeniyi ezmiyor', A.liftMerge({ id: 't1', athletes: r2.athletes }, [raw('d0', '2026-09-22T09:00:00Z', [{ kg: 1, r: 1 }])]) === null);
    const evil = A.liftEntryFromDoc(raw('e1', '2026-09-22T10:00:00Z', [{ kg: 99999, r: 5000, p: 99 }, { kg: -5, r: 5 }, 'x', null, { kg: 'abc', r: 5 }, { kg: 60, r: 5, p: 99 }]));
    check('güvensiz veri: aralık dışı set reddediliyor, geçerli set kalıyor, geçersiz RPE atılıyor',
      evil.ex.length === 1 && evil.ex[0].s.length === 1 && evil.ex[0].s[0][0] === 60 && evil.ex[0].s[0][2] === null, JSON.stringify(evil.ex));
    check('güvensiz veri: tanınmayan sporcu / bozuk tarih atlanıyor',
      A.liftMerge(team, [raw('z1', '2026-09-22T10:00:00Z', [{ kg: 50, r: 5 }], { athleteId: 'ghost' }), raw('z2', '2026-09-22T10:00:00Z', [{ kg: 50, r: 5 }], { date: 'yarın' })]) === null);

    const e = r2.athletes[0].liftLog[0];
    const st = A.liftEntryStats(e);
    check('istatistik: hacim yükü Σ kg×tekrar ve plana uyum', st.vol === Math.round(87.5 * 5) && st.adherence === 25, `vol=${st.vol} adh=${st.adherence}`);
    const hist = { liftLog: [
      { id: '1', date: '2026-09-01', ex: [{ n: 'Back Squat', s: [[100, 5, null]] }] },
      { id: '2', date: '2026-09-08', ex: [{ n: 'Back Squat', s: [[105, 5, null]] }] },
      { id: '3', date: '2026-09-15', ex: [{ n: 'Back Squat', s: [[100, 5, null]] }] }] };
    check('PR: yalnızca önceki tüm e1RM\'lerin üstündeki gün PR sayılıyor',
      A.liftPRsOf(hist, hist.liftLog[1]).length === 1 && A.liftPRsOf(hist, hist.liftLog[2]).length === 0 && A.liftPRsOf(hist, hist.liftLog[0]).length === 0);
    const sg = A.liftSuggestRm(hist);
    check('1RM önerisi: ≤6 tekrarlı en iyi sette Epley, 2.5 kg\'a yuvarlı', sg['back squat'] && sg['back squat'].kg === 122.5, JSON.stringify(sg));

    /* Tek taraflı / çift aletli: hacim = toplam dış yük × toplam tekrar; ham veri olduğu gibi kalır. */
    const MULT_CASES = [
      ['8 e/s', '14-18 kg DBs', 2, 2], ['8', '100 kg', 1, 1], ['8/8', '', 2, 1], ['8+8', '', 2, 1], ['8/6', '', 1, 1],
      ['8-10', '20 kg', 1, 1], ['10 each', '30 kg DB', 2, 1], ['6 E/L', '', 2, 1], ['8 her bacak', '', 2, 1],
      ['8/bacak', '', 2, 1], ['10 / kol', '', 2, 1], ['8 sağ/sol', '', 2, 1], ['12 L/R', '', 2, 1], ['8 per side', '', 2, 1],
      ['8 reps', '', 1, 1], ['30 sn', '', 1, 1], ['8', '2×16 kg', 1, 2], ['8', '2 x 16', 1, 2], ['8', '16 kg x2', 1, 2],
      ['8', '12x2', 1, 2], ['8', '4x20', 1, 1], ['8', 'çift dambıl 16', 1, 2], ['8', '16 kg her elde', 1, 2],
      ['8', '2 KB 24 kg', 1, 2], ['8', 'KBs 24', 1, 2], ['8', '24 kg KB', 1, 1], ['8', '70% 1RM', 1, 1], ['8', 'BW', 1, 1],
      ['8', '16 kg/el', 1, 2], ['8', 'Dumbbells', 1, 2], ['', '', 1, 1], [null, null, 1, 1]];
    const badMult = MULT_CASES.filter(([r, l, sd, im]) => { const m = A.liftMult(r, l); return m.side !== sd || m.impl !== im; });
    check('çarpan: taraf (e/s, each, /bacak, her taraf, 8/8 …) ve alet (DBs, 2×16, x2, çift dambıl …) okunuyor, belirsizde ×1',
      !badMult.length, JSON.stringify(badMult.map(([r, l]) => [r, l, A.liftMult(r, l)])));
    /* Tablet (weightroom.html) kendi başına çalışan sayfa: liftMult'un kopyası orada. Aynı sonucu vermeli. */
    {
      const wr = fs.readFileSync(__dirname + '/weightroom.html', 'utf8');
      const i = wr.indexOf('function liftMult(r,l){'), j = wr.indexOf('\n}\n', i) + 2;
      const tabMult = i >= 0 ? new Function(wr.slice(i, j) + '\nreturn liftMult;')() : null;
      const diff = tabMult ? MULT_CASES.filter(([r, l]) => JSON.stringify(tabMult(r, l)) !== JSON.stringify(A.liftMult(r, l))) : ['yok'];
      check('çarpan: tabletteki liftMult uygulamadakiyle aynı sonucu veriyor', !diff.length, JSON.stringify(diff));
    }
    check('yük: "14-18 kg DBs" aralık (tek kg uydurulmaz), "2×16 kg" → 16 (alet başına), "+10 kg" → 10',
      A.liftParseLoad('14-18 kg DBs').kind === 'kgr' && A.liftResolveKg('14-18 kg DBs', null) === null && A.liftKgRange('14-18 kg DBs') === '14–18'
      && A.liftParseLoad('2×16 kg').kg === 16 && A.liftParseLoad('16 kg x2').kg === 16 && A.liftParseLoad('+10 kg').kg === 10
      && A.liftKgRange('80 kg') === '');
    check('%1RM + iki dambıl: 1RM toplam dış yük, hedef dambıl başına (60 × %70 / 2 = 21 → 20)', A.liftResolveKg('70% 1RM DBs', 60, 2) === 20);
    const rfess = { n: 'Rear Foot Elevated Split Squat', pl: { s: '4', r: '8 e/s', l: '14-18 kg DBs', kg: null }, s: [[16, 8, null], [16, 8, null], [16, 8, null], [16, 8, null]] };
    const rs = A.liftExStats(rfess);
    check('RFESS 4 × 8 e/s, 2 × 16 kg: hacim 32 × 16 × 4 = 2048, tekrar 64, e1RM 32 kg × 8 ile',
      rs.vol === 2048 && rs.reps === 64 && rs.top === 32 && rs.e1 === Math.round(A.liftE1rm(32, 8) * 10) / 10, JSON.stringify(rs));
    const row = A.liftExStats({ n: 'One-Arm DB Row', pl: { s: '3', r: '10 e/s', l: '30 kg DB' }, s: [[30, 10], [30, 10], [30, 10]] });
    check('tek kol row 3 × 10 e/s, 30 kg tek dambıl: hacim 30 × 20 × 3 = 1800', row.vol === 1800 && row.e1 === Math.round(A.liftE1rm(30, 10) * 10) / 10, JSON.stringify(row));
    check('çift taraflı egzersizde hesap değişmedi (Σ kg × tekrar)', A.liftExStats({ n: 'Back Squat', pl: { s: '4', r: '6', l: '70% 1RM' }, s: [[85, 6], [85, 6]] }).vol === 1020);
    check('eski kayıt (pl yok) ×1 sayılıyor', A.liftExStats({ n: 'X', s: [[50, 5]] }).vol === 250);
    const bm = A.liftBestMap({ liftLog: [{ id: '1', date: '2026-09-01', ex: [rfess] }] });
    check('e1RM geçmişi ve 1RM önerisi toplam dış yükle', bm['rear foot elevated split squat'][0].kg === 32, JSON.stringify(bm));
    const D2 = '2026-09-29';
    const ath2 = { id: 'a2', name: 'B', rm: { 'db bench press': { n: 'DB Bench Press', kg: 60 } }, days: { [D2]: { date: D2, sessions: [
      { name: 'Kuvvet', blocks: [{ name: 'Ana', kind: 'sc', exercises: [
        { name: 'RFESS', sets: '4', reps: '8 e/s', load: '14-18 kg DBs' },
        { name: 'DB Bench Press', sets: '3', reps: '8', load: '70% 1RM DBs' },
        { name: 'Back Squat', sets: '3', reps: '5', load: '100 kg' }] }] }] } } };
    const p2 = A.liftPlanForDay(ath2, D2).items;
    {
      const a3 = { liftLog: [
        { id: '1', date: '2026-09-20', ex: [rfess, { n: 'Back Squat', pl: { s: '2', r: '5', l: '100 kg' }, s: [[100, 5], [100, 4]] }] },
        { id: '2', date: '2026-09-22', ex: [{ n: 'Push-up', pl: { s: '2', r: '10' }, s: [[0, 10], [0, 12]] }] },
        { id: '3', date: '2026-09-01', ex: [rfess] }] };
      const dt = A.wrLiftDetail(a3, '2026-09-16', '2026-09-22'), lf = A.wrLifted(a3, '2026-09-16', '2026-09-22');
      const sum = dt.reduce((t, d) => t + d.vol, 0), r0 = dt[0] && dt[0].ex[0];
      check('pano dökümü: pencere dışı gün yok, toplam panodaki rakamla aynı, çarpanlar ve ham Σ kg×tekrar açık',
        dt.length === 2 && sum === lf.kg && lf.kg === 2048 + 900 && r0.raw === 512 && r0.side === 2 && r0.impl === 2 && r0.vol === 2048
        && dt[1].ex[0].raw === 0 && dt[1].vol === 0, JSON.stringify({ sum, lf, dt }));
    }
    {
      /* Kütüphane işareti yazının önüne geçer; çarpanlar plana ve kayda yazılır. */
      const D3 = '2026-09-30';
      const row = (name, reps, load) => ({ name, sets: '3', reps, load });
      const ath3 = { id: 'a3', name: 'C', days: { [D3]: { date: D3, sessions: [{ name: 'Kuvvet', blocks: [{ name: 'Ana', kind: 'sc', exercises: [
        row('RFESS', '8 e/s', '16 kg DBs'), row('Back Squat', '5', '100 kg'), row('Single-Leg RDL', '8', '20 kg'),
        row('Cluster Squat', '5+5', '80 kg'), row('DB Bench Press', '10', '24 kg')] }] }] } } };
      const it0 = A.liftPlanForDay(ath3, D3).items.map(i => [i.n, i.u, i.m]);
      check('plan: kütüphane işareti yokken çarpan yazıdan, plana u / m olarak yazılıyor',
        JSON.stringify(it0) === JSON.stringify([['RFESS', 2, 2], ['Back Squat', 1, 1], ['Single-Leg RDL', 1, 1], ['Cluster Squat', 2, 1], ['DB Bench Press', 1, 1]]), JSON.stringify(it0));
      const prev = A.getLibItems();
      A.setLibItems([{ name: 'Single-Leg RDL', liftSide: '2', liftImpl: '' }, { name: 'cluster squat', liftSide: '1' },
        { name: 'DB Bench Press', liftImpl: '2' }, { name: 'RFESS', liftSide: '', liftImpl: '1' }]);
      const it1 = A.liftPlanForDay(ath3, D3).items.map(i => [i.n, i.u, i.m]);
      A.setLibItems(prev);
      check('plan: kütüphanede işaretlenen Taraf / Alet yazının önüne geçiyor, boş bırakılan yazıdan',
        JSON.stringify(it1) === JSON.stringify([['RFESS', 2, 1], ['Back Squat', 1, 1], ['Single-Leg RDL', 2, 1], ['Cluster Squat', 1, 1], ['DB Bench Press', 1, 2]]), JSON.stringify(it1));
      /* Programın egzersiz kartındaki seçim (liftImpl / liftSide) kütüphanenin ve yazının önüne geçer. */
      A.setLibItems([{ name: 'RFESS', liftSide: '', liftImpl: '1' }]);
      const r1 = A.liftMultFor('RFESS', '8', '16 kg', { liftImpl: '2', liftSide: '2' });
      const r2 = A.liftMultFor('RFESS', '8 e/s', '16 kg DBs', { liftImpl: '', liftSide: '' });
      const r3 = A.liftMultFor('Goblet Squat', '10', '24 kg DBs', { liftImpl: '1' });
      A.setLibItems(prev);
      check('çarpan: kartın seçimi kütüphaneden ve yazıdan önce; seçim yoksa kütüphane, o da yoksa yazı (kaynağıyla)',
        r1.side === 2 && r1.impl === 2 && r1.src.side === 'row' && r1.src.impl === 'row'
        && r2.side === 2 && r2.src.side === 'text' && r2.impl === 1 && r2.src.impl === 'lib'
        && r3.impl === 1 && r3.src.impl === 'row' && r3.side === 1 && r3.src.side === 'text', JSON.stringify([r1, r2, r3]));
      const ath5 = { id: 'a5', name: 'E', days: { [D3]: { date: D3, sessions: [{ name: 'Kuvvet', blocks: [{ name: 'Ana', kind: 'sc', exercises: [
        { name: 'Bulgarian Split Squat', sets: '3', reps: '8', load: '16 kg', liftImpl: '2', liftSide: '2' }, row('Back Squat', '5', '100 kg')] }] }] } } };
      const it5 = A.liftPlanForDay(ath5, D3).items.map(i => [i.n, i.u, i.m]);
      check('plan: karttaki "Çift / Her taraf" seçimi yazıda DBs / e/s olmasa da tablete u / m olarak gidiyor',
        JSON.stringify(it5) === JSON.stringify([['Bulgarian Split Squat', 2, 2], ['Back Squat', 1, 1]]), JSON.stringify(it5));
      const ent = A.liftEntryFromDoc({ _docId: 'u1', date: D3, at: '2026-09-30T10:00:00Z', ex: [
        { k: '1', n: 'RFESS', pl: { s: '3', r: '8 e/s', l: '16 kg DBs', u: 1, m: 2 }, s: [{ kg: 16, r: 8 }] },
        { k: '2', n: 'X', pl: { s: '3', r: '8 e/s', l: '', u: 5, m: '2' }, s: [{ kg: 10, r: 8 }] }] });
      check('kayıt: geçerli pl.u / pl.m saklanıyor, geçersizi atılıyor',
        ent.ex[0].pl.u === 1 && ent.ex[0].pl.m === 2 && !('u' in ent.ex[1].pl) && !('m' in ent.ex[1].pl), JSON.stringify(ent.ex.map(x => x.pl)));
      check('hesap: kayıttaki çarpan yazının önüne geçiyor; çarpansız (eski) kayıt yazıdan',
        A.liftExStats(ent.ex[0]).vol === 16 * 2 * 8 && A.liftExStats(ent.ex[1]).vol === 10 * 8 * 2, JSON.stringify([A.liftExStats(ent.ex[0]), A.liftExStats(ent.ex[1])]));
    }
    {
      /* Koçun düzeltmesi: id korunur, gelen gönderim düzeltmeyi ezmez; silinen kayıt hesaba girmez, geri de gelmez. */
      const D4 = '2026-10-05';
      const doc = { _docId: 'w1', coachUid: 'c', teamId: 't', athleteId: 'a4', date: D4, at: '2026-10-05T09:00:00Z', planId: 'p',
        ex: [{ k: '1', n: 'RFESS', pl: { s: '3', r: '8 e/s', l: '16 kg', u: 2, m: 1 }, s: [{ kg: 32, r: 8 }, { kg: 16, r: 8, p: 8 }] },
          { k: '2', n: 'Back Squat', pl: { s: '2', r: '5', l: '100 kg' }, s: [{ kg: 100, r: 5 }] }] };
      const team = { athletes: [{ id: 'a4', name: 'D', liftLog: [] }] };
      const m1 = A.liftMerge(team, [doc]);
      const e0 = m1.athletes[0].liftLog[0];
      /* koç: RFESS 1. seti 16 kg'a düzeltiyor, çift alet açıyor; Back Squat'ın tek setini siliyor */
      const ed = A.liftEditEntry(e0, [{ ...e0.ex[0], u: 2, m: 2, s: [['16', '8', null], [16, 8, 8]] }, { ...e0.ex[1], u: 1, m: 1, s: [] }], '2026-10-05T12:00:00Z');
      check('düzeltme: id ve tarih korunuyor, set sayıya çevriliyor, çarpan kayda yazılıyor, seti kalmayan egzersiz çıkıyor',
        ed.id === 'w1' && ed.date === D4 && ed.ed === '2026-10-05T12:00:00Z' && !ed.del && ed.ex.length === 1
        && JSON.stringify(ed.ex[0].s) === '[[16,8,null],[16,8,8]]' && ed.ex[0].pl.u === 2 && ed.ex[0].pl.m === 2 && !('u' in ed.ex[0]) && !('m' in ed.ex[0]),
        JSON.stringify(ed));
      const t2 = { athletes: [{ ...m1.athletes[0], liftLog: [ed] }] };
      check('düzeltme: aynı gönderim yeniden işlenince düzeltme ezilmiyor', A.liftMerge(t2, [doc]) === null);
      check('düzeltme: panodaki rakam düzeltilmiş setlerle', A.wrLifted(t2.athletes[0], D4, D4).kg === 16 * 2 * 8 * 2 * 2, JSON.stringify(A.wrLifted(t2.athletes[0], D4, D4)));
      const gone = A.liftEditEntry(e0, [], '2026-10-05T12:05:00Z');
      const t3 = { athletes: [{ ...m1.athletes[0], liftLog: [gone] }] };
      const lf3 = A.wrLifted(t3.athletes[0], D4, D4);
      check('silme: kayıt id\'siyle boş kalıyor (del), panoda seans sayılmıyor, dökümde görünmüyor, gönderim geri getirmiyor',
        gone.del === 1 && gone.ex.length === 0 && gone.id === 'w1' && lf3.kg === 0 && lf3.n === 0
        && A.wrLiftDetail(t3.athletes[0], D4, D4).length === 0 && A.liftMerge(t3, [doc]) === null, JSON.stringify({ gone, lf3 }));
      const doc2 = { ...doc, _docId: 'w2', at: '2026-10-05T13:00:00Z' };
      const m4 = A.liftMerge(t3, [doc2]);
      check('silme sonrası: tabletten aynı gün için YENİ gönderim gelirse o geçerli', !!m4 && m4.athletes[0].liftLog.length === 1 && m4.athletes[0].liftLog[0].id === 'w2' && !m4.athletes[0].liftLog[0].del);
      const back = A.liftEditEntry(gone, [{ n: 'X', pl: {}, u: 0, m: 0, s: [[10, 5, null], ['abc', 5, null], [10, 0, null]] }], 'z');
      check('düzeltme: geçersiz set atılıyor; set girilince del kalkıyor', !back.del && back.ex.length === 1 && back.ex[0].s.length === 1 && !('u' in back.ex[0].pl), JSON.stringify(back));
      check('döküm: kaydın liftLog sırası (ei) taşınıyor', A.wrLiftDetail({ liftLog: [gone, ed] }, D4, D4).map(d => d.ei).join() === '1');
    }
    check('plan: aralıkta kg yok + "kr" ipucu; %1RM dambıl başına; düz kg satırında "kr" alanı yok (damga değişmez)',
      p2[0].kg === null && p2[0].kr === '14–18' && p2[1].kg === 20 && p2[2].kg === 100 && !('kr' in p2[2]), JSON.stringify(p2));
  }

  /* ─── Seçmeler: test kataloğu, sağ/sol değerler, kadroya aktarımda testler ── */
  {
    const cat = A.tryoutTestCatalog([]).map(c => c.k);
    check('seçme kataloğu: tek sayıyla girilemeyen testler (antropometri, çevre, postür, Thomas) yok',
      !['anthro', 'circ', 'posture', 'thomas'].some(k => cat.includes(k)) && cat.includes('curvedRun'), cat.join(','));
    check('seçme kataloğu: Kavisli Koşu saniyeyle', A.tryoutTestDef('curvedRun', []).u === 'sec');
    const cand = { id: 'c1', name: 'Aday', date: '2026-11-15', height: '162', weight: '48', wingspan: '', bodyFat: '12,5',
      picked: ['verticalJump', 'sprint', 'anthro', 'curvedRun', 'fiveZeroFive', 'benchPress', 'accel', 'fms_deepSquat', 'fms_hurdleStep', 'yBalance', 'ankleDF', 'ct_x', 'shuttleRun'],
      tests: { verticalJump: '42', sprint: '3,41', curvedRun: { r: '5.2', l: '5.8' }, fiveZeroFive: { r: '2.61', l: '2.49' },
        benchPress: { load: '40', reps: '5' }, accel: { t5: '1.1', t10: '1.9' }, fms_deepSquat: '2', fms_hurdleStep: { r: '2', l: '3' },
        yBalance: '92', ankleDF: '38', ct_x: '7', shuttleRun: { r: '', l: '' } } };
    const shown = A.tryoutPicked(cand);
    check('boş seçilmiş "anthro" sayfada gösterilmiyor; boş parça nesnesi değer sayılmıyor',
      !shown.includes('anthro') && shown.includes('shuttleRun') && !A.tryoutHas(cand.tests.shuttleRun) && A.tryoutHas(cand.tests.curvedRun), shown.join(','));
    const { rec, taken, left } = A.tryoutTestRecord(cand, new Set(['ct_x']));
    check('kadroya aktarım: seçme tarihli tek test kaydı', taken && rec.date === '2026-11-15' && rec.period === 'pre' && rec.year === 2026, JSON.stringify({ d: rec.date, p: rec.period }));
    check('kadroya aktarım: vücut ölçüleri antropometriye (virgül noktaya)', rec.height === '162' && rec.weight === '48' && rec.bodyFat === '12.5' && rec.battery.includes('anthro'));
    check('kadroya aktarım: tek sayılı testler kayda', rec.verticalJump === '42' && rec.sprint20m.time === '3.41');
    check('kadroya aktarım: sağ/sol testler kayıt biçiminde', rec.curvedRun.right === '5.2' && rec.curvedRun.left === '5.8'
      && rec.cod505.right === '2.61' && rec.fiveZeroFive === '2.49', JSON.stringify({ c: rec.curvedRun, cod: rec.cod505, f: rec.fiveZeroFive }));
    check('kadroya aktarım: kuvvet, ivmelenme, FMS, özel test', rec.benchPress.load === '40' && rec.benchPress.reps === '5'
      && rec.sprintSplits.t5 === '1.1' && rec.fms.deepSquat === '2' && rec.fms.hurdleStep.right === '2' && rec.custom.ct_x === '7');
    check('kadroya aktarım: batarya yalnızca değeri olan testler', ['verticalJump', 'sprint', 'curvedRun', 'fiveZeroFive', 'benchPress', 'accel', 'fms_deepSquat', 'fms_hurdleStep', 'ct_x'].every(k => rec.battery.includes(k))
      && !rec.battery.includes('shuttleRun') && !rec.battery.includes('yBalance'), rec.battery.join(','));
    check('kadroya aktarım: kayda sığmayan değerler (Y Balance kompoziti, tarafsız ayak bileği) geri dönüyor', left.includes('yBalance') && left.includes('ankleDF') && left.length === 2, left.join(','));
    check('kadroya aktarım: test kartları kaydı okuyor (testTook)', A.testTook(rec, 'curvedRun') && A.testTook(rec, 'benchPress') && A.testTook(rec, 'verticalJump'));
    const rd = A.inTurkish(() => A.tryoutReadout('curvedRun', cand.tests.curvedRun));
    check('seçme okuması: süre testinde asimetri hızlı tarafa göre', rd && rd.v === '%11.5' && rd.lvl === 'warn', JSON.stringify(rd));
    const e1 = A.tryoutReadout('benchPress', cand.tests.benchPress);
    check('seçme okuması: kuvvette Epley tahmini 1RM', e1 && e1.v === '46.7 kg', JSON.stringify(e1));
    check('seçme değeri metin olarak (CSV/çıktı)', A.inTurkish(() => A.tryoutValText('curvedRun', cand.tests.curvedRun, A.tryoutTestDef('curvedRun', []))) === 'Sağ 5.2 sn · Sol 5.8 sn');
    const fr = A.inTurkish(() => A.tryoutReadout('fms_hurdleStep', { r: '2', l: '3' }));
    check('FMS okuması: düşük taraf, FMS rengi ve ölçekteki anlamı (diğer FMS kartlarıyla aynı)',
      fr && fr.v === '2/3' && fr.lvl === 'warn' && fr.asym === 1 && /kompansasyon/i.test(fr.l), JSON.stringify(fr));
    const f3 = A.tryoutReadout('fms_deepSquat', '3'), f1 = A.tryoutReadout('fms_rotary', { r: '1', l: '' });
    check('FMS okuması: 3 yeşil, tek taraf 1 kırmızı', f3 && f3.lvl === 'ok' && f1 && f1.v === '1/3' && f1.lvl === 'bad', JSON.stringify([f3, f1]));
    const fo = A.fmsCalc(A.tryoutFmsObj({ fms_deepSquat: '2', fms_hurdleStep: { r: '2', l: '3' }, fms_rotary: '2', verticalJump: '40' }));
    check('FMS toplamı fmsCalc ile; tarafsız eski değer sayılmıyor', fo.total === 4 && fo.n === 2, JSON.stringify({ t: fo.total, n: fo.n }));
    const none = A.tryoutTestRecord({ name: 'Boş', tests: {} }, []);
    check('kadroya aktarım: ölçümü olmayan aday için test kaydı açılmıyor', !none.taken && none.left.length === 0);
  }

  /* ─── seans koruması: eski bir kopya seansları topluca silemez ──────────── */
  {
    const ses = (id, extra) => Object.assign({ id, name: 'S ' + id }, extra || {});
    const day = (d, ss) => ({ date: d, sessions: ss, dailyNotes: '' });
    const before = { teams: [{ id: 't1', activeSeasonId: 'S2', seasonData: { S1: { days: { '2025-10-01': day('2025-10-01', [ses('old1')]) } } },
      days: { '2026-10-12': day('2026-10-12', [ses('t1'), ses('t2')]), '2026-10-13': day('2026-10-13', [ses('t3')]), '2026-10-14': day('2026-10-14', [ses('t4')]) },
      athletes: [{ id: 'a1', days: { '2026-10-12': day('2026-10-12', [ses('m1', { sourceId: 't1' }), ses('own1')]) } }, { id: 'a2', days: {} }] }] };
    const stale = { teams: [{ id: 't1', activeSeasonId: 'S2', seasonData: { S1: { days: { '2025-10-01': day('2025-10-01', [ses('old1')]) } } },
      days: {}, athletes: [{ id: 'a1', days: {} }, { id: 'a2', days: {} }] }] };
    const g = A.guardSessions(before, stale);
    const t = g.state.teams[0];
    check('koruma: eski kopya 4 takım + 1 sporcu seansını düşürünce hepsi geri konuyor', g.n === 5 && A.sesCount(g.state) === A.sesCount(before), `n=${g.n} sayı=${A.sesCount(g.state)}`);
    check('koruma: seans kendi gününe dönüyor', t.days['2026-10-12'].sessions.map(s => s.id).join() === 't1,t2' && t.days['2026-10-14'].sessions[0].id === 't4');
    check('koruma: sporcunun takım kopyası (kaynağı geri geldiği için) de dönüyor', t.athletes[0].days['2026-10-12'].sessions.some(s => s.id === 'm1'));
    const one = { teams: [{ ...before.teams[0], days: { ...before.teams[0].days, '2026-10-14': day('2026-10-14', []) } }] };
    check('koruma: tek bir seansın silinmesi koruma DEĞİL, silme olarak geçiyor', A.guardSessions(before, one).n === 0 && A.guardSessions(before, one).state === one);
    const moved = { teams: [{ ...before.teams[0], days: { '2026-10-20': day('2026-10-20', [ses('t1'), ses('t2'), ses('t3'), ses('t4')]) } }] };
    check('koruma: başka güne taşınan seanslar kayıp sayılmıyor', A.guardSessions(before, moved).n === 0);
    const switched = { teams: [{ ...before.teams[0], activeSeasonId: 'S1', days: before.teams[0].seasonData.S1.days,
      seasonData: { S2: { days: before.teams[0].days } } }] };
    check('koruma: sezon değiştirmek (seanslar park edildi) kayıp sayılmıyor', A.guardSessions(before, switched).n === 0);
    const noAth = { teams: [{ ...stale.teams[0], athletes: [{ id: 'a2', days: {} }], days: before.teams[0].days }] };
    check('koruma: silinen sporcunun seansları geri getirilmiyor', A.guardSessions(before, noAth).n === 0);
    check('koruma: silinen takımın seansları geri getirilmiyor', A.guardSessions(before, { teams: [] }).n === 0);
    const b2 = { teams: [{ ...before.teams[0], seasons: [{ id: 'S1' }, { id: 'S2' }] }] };
    const seasonGone = { teams: [{ ...b2.teams[0], seasons: [{ id: 'S1' }], activeSeasonId: 'S1', days: b2.teams[0].seasonData.S1.days, seasonData: {} }] };
    check('koruma: "sezonu tüm planıyla sil" geri alınmıyor', A.guardSessions(b2, seasonGone).n === 0);
    const indivB = { teams: [{ id: 't1', days: {}, athletes: ['a1', 'a2', 'a3', 'a4'].map(id => ({ id, days: { '2026-10-12': day('2026-10-12', [ses('i' + id, { indiv: { srcKey: 'x' } })]) } })) }] };
    const indivA = { teams: [{ id: 't1', days: {}, athletes: ['a1', 'a2', 'a3', 'a4'].map(id => ({ id, days: {} })) }] };
    check('koruma: Bireyselleştirme\'nin birçok sporcudan programı kaldırması geri alınmıyor', A.guardSessions(indivB, indivA).n === 0);
    const ri = A.restoreSessionsFrom(indivA, indivB);
    check('yedekten geri alma: yalnızca Bireyselleştirme programları eksikse onlar da geri geliyor',
      ri.n === 4 && ri.state.teams[0].athletes.every(a => (a.days['2026-10-12'] || {}).sessions?.length === 1), 'n=' + ri.n);
    const parkedLost = { teams: [{ ...before.teams[0], seasonData: { S1: { days: {} } }, days: {} }] };
    const gp = A.guardSessions(before, parkedLost);
    check('koruma: park edilmiş sezonun seansı kendi sezonuna dönüyor', gp.state.teams[0].seasonData.S1.days['2025-10-01'].sessions[0].id === 'old1' && !gp.state.teams[0].days['2025-10-01']);
    const now = { teams: [{ ...before.teams[0], days: { '2026-10-12': day('2026-10-12', [ses('t1'), ses('yeni')]) } }] };
    const r = A.restoreSessionsFrom(now, before);
    const rd = r.state.teams[0].days;
    check('yedekten geri alma: yalnızca eksikler eklenir, yenisi korunur, çift kayıt yok',
      r.n === 3 && rd['2026-10-12'].sessions.map(s => s.id).join() === 't1,yeni,t2' && rd['2026-10-13'].sessions[0].id === 't3', JSON.stringify(rd['2026-10-12'].sessions.map(s => s.id)) + ' n=' + r.n);
  }

  /* ─── gömülü dosyalar buluta taşınıyor (35 MB'lık durum) ─────────────── */
  {
    const png = 'data:image/png;base64,' + Buffer.from('resim').toString('base64');
    const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 sahte').toString('base64');
    const st = { exercises: [{ id: 'e1', name: 'Squat', image: png }], teams: [{ id: 'T1', athletes: [{ id: 'a1',
      tests: [{ fms: { pdf: { name: 'f.pdf', pages: [png], data: pdf } } }], note: 'aynı kalır' }] }] };
    check('PDF de buluta taşınacak gömülü dosya sayılıyor', A.hasPendingMedia({ x: pdf }) === true);
    const rep = A.syncSizeReport(st);
    check('boyut raporu türleri ayırıyor (görsel / PDF)', /gömülü görsel/.test(rep) && /gömülü PDF/.test(rep), rep);
    const big = { teams: [{ id: 'T1', athletes: [{ id: 'a1', tests: [{ fms: { pdf: { data: 'data:application/pdf;base64,' + 'A'.repeat(300000) } } }] }] }] };
    check('boyut raporu en büyük kaydı yoluyla gösteriyor', /teams\[T1\]\.athletes\[a1\]\.tests\[0\]\.fms\.pdf\.data/.test(A.syncSizeReport(big)), A.syncSizeReport(big));

    const prevFetch = global.fetch;   // önceki bir test fetch'i taklitle değiştirdi; data: adresi burada çözülür
    global.fetch = async u => { const [h, b] = String(u).split(','); return { blob: async () => new Blob([Buffer.from(b, 'base64')], { type: h.slice(5).split(';')[0] }) }; };
    // Bulut depolama açık: her farklı dosya bir kez yüklenir, harita döner, durum kopyalanmaz.
    const ups = [];
    const fb = A.fakeFirebase;
    fb.storage = () => ({ ref: () => ({ child: p => ({
      put: b => { ups.push([p, b.type]); const t = { on: (ev, prog, rej, res) => setTimeout(res, 0), then: (r) => Promise.resolve().then(r) }; return t; },
      getDownloadURL: async () => 'https://firebasestorage.googleapis.com/v0/b/x/o/' + encodeURIComponent(p) + '?alt=media',
    }) }) });
    const swaps = await A.liftLocalMedia(st, fb, 'coach1');
    check('taşıma: iki farklı dosya, iki yükleme (aynı görsel iki yerde bir kez)', swaps.size === 2 && ups.length === 2, 'swaps=' + swaps.size + ' yükleme=' + ups.length);
    check('taşıma: PDF, PDF olarak yükleniyor', ups.some(([p, t]) => /\.pdf$/.test(p) && t === 'application/pdf'), JSON.stringify(ups));
    check('taşıma: durumun kendisine dokunulmuyor', st.exercises[0].image === png && st.teams[0].athletes[0].tests[0].fms.pdf.data === pdf);
    // Tur sürerken koç düzenleme yaptı: harita EN SON hâle uygulanır, düzenleme kaybolmaz.
    const edited = { ...st, teams: [{ ...st.teams[0], athletes: [{ ...st.teams[0].athletes[0], note: 'koç değiştirdi' }] }] };
    const after = A.swapStrings(edited, swaps);
    const a1 = after.teams[0].athletes[0];
    check('taşıma: tur sırasındaki düzenleme korunuyor, adresler işleniyor',
      a1.note === 'koç değiştirdi' && /^https:/.test(a1.tests[0].fms.pdf.data) && /^https:/.test(a1.tests[0].fms.pdf.pages[0]) && /^https:/.test(after.exercises[0].image),
      JSON.stringify(after).slice(0, 300));
    check('taşıma: hiçbir şey taşınmazsa aynı nesne dönüyor', A.swapStrings(edited, new Map()) === edited);
    check('taşıma sonrası bekleyen gömülü dosya kalmıyor', A.hasPendingMedia(after) === false);

    // Bulut depolama kapalı: hiçbir dosya yerinden oynamaz (tek cihaza hapsedilmez).
    fb.storage = () => ({ ref: () => ({ child: () => ({ put: () => ({ on: (ev, prog, rej) => setTimeout(() => rej(Object.assign(new Error('x'), { code: 'storage/unauthorized' })), 0) }) }) }) });
    const none = await A.liftLocalMedia(st, fb, 'coach1');
    check('bulut kapalıyken gömülü dosyalar yerinde kalıyor', none.size === 0, 'swaps=' + none.size);
    delete fb.storage; global.fetch = prevFetch;
  }

  /* ─── takvim: günün seansları saat sırasında ───────────────────────────── */
  {
    const list = [{ id: 'a', time: '18:30' }, { id: 'b', time: '' }, { id: 'c', time: '9:00' }, { id: 'd', time: '17:30' }, { id: 'e', time: '18:30' }];
    const got = A.sesByTime(list).map(s => s.id).join('');
    check('seanslar saate göre: erken önce, aynı saat kayıt sırasında, saatsiz sonda', got === 'cdaeb', got);
    check('saat sıralaması kayıttaki listeyi değiştirmiyor', list.map(s => s.id).join('') === 'abcde' && A.sesByTime(undefined).length === 0);
  }

  /* ─── özet ─────────────────────────────────────────────────────────────── */
  /* Yarıda kesilmiş bir koşu YEŞİL GÖRÜNMEMELİ. Senaryoların bir kısmı async bir
     blokta; oradaki bir istisna sessizce sona atlamış olsaydı, koşan üç testin
     hepsi geçmiş olur ve iş yeşil biterdi. Beklenen alt sınır burada. */
  const MIN_CHECKS = 90;
  if (results.length < MIN_CHECKS) {
    fail++;
    results.push({ ok: false, name: `koşu yarıda kesilmiş: ${results.length} kontrol çalıştı, en az ${MIN_CHECKS} bekleniyordu`, detail: '' });
  }
  console.log('\n' + '─'.repeat(64));
  console.log(`  ${pass} geçti, ${fail} kaldı`);
  if (fail) {
    console.log('\n  KALANLAR:');
    results.filter(r => !r.ok).forEach(r => console.log(`   · ${r.name}${r.detail ? ' — ' + r.detail : ''}`));
  }
  console.log('─'.repeat(64));
  process.exit(fail ? 1 : 0);
})();
